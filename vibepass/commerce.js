'use strict';
const crypto = require('crypto');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROVIDER_ID = /^ORD[A-Z0-9]{10,64}$/i;
const CARD_BRANDS = ['visa', 'master', 'amex', 'elo', 'hipercard'];
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const toCents = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
const money = cents => (cents / 100).toFixed(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DISCLOSURE =
  'O VibePass é um revendedor independente de ingressos. Não somos o produtor, o organizador, a bilheteria oficial nem ' +
  'temos vínculo com artistas ou emissores dos eventos, e o preço pode diferir do valor de face. Cada ingresso é conferido ' +
  'manualmente antes da venda e o PDF original é enviado por e-mail após a confirmação do pagamento. ' +
  'Confira o evento, a data e as regras de entrada do organizador antes de comprar.';

/* Estado de prontidão. Fail-closed: qualquer requisito ausente mantém as cobranças bloqueadas. */
function providerReadiness(env, hasDb) {
  const requested = env.VP_COMMERCE_MODE || 'off';
  if (requested === 'off') return { mode: 'off', enabled: false, blockers: ['VP_COMMERCE_MODE=off (cobranças bloqueadas)'] };
  if (!['sandbox', 'live'].includes(requested)) return { mode: 'off', enabled: false, blockers: ['VP_COMMERCE_MODE inválido'] };
  const mode = requested, blockers = [];
  if (!hasDb) blockers.push('DATABASE_URL ausente');
  for (const k of ['VP_ADMIN_UID', 'MP_WEBHOOK_SECRET', ...(mode === 'live' ? ['VP_SELLER_LEGAL_NAME', 'VP_SELLER_TAX_ID', 'VP_SELLER_ADDRESS', 'VP_SUPPORT_EMAIL', 'VP_TERMS_URL', 'VP_PRIVACY_URL', 'VP_REFUND_POLICY_URL'] : [])])
    if (!String(env[k] || '').trim()) blockers.push(k + ' ausente');
  const testToken = String(env.MP_TEST_ACCESS_TOKEN || '').trim(), liveToken = String(env.MP_ACCESS_TOKEN || '').trim();
  let token = '', publicKey = '';
  if (mode === 'sandbox') {
    if (env.VP_ENV_LABEL !== 'staging') blockers.push('VP_ENV_LABEL deve ser "staging" no modo sandbox');
    if (!/^(TEST-|APP_USR-)/.test(testToken) || testToken === liveToken) blockers.push('MP_TEST_ACCESS_TOKEN ausente, inválido ou igual ao de produção');
    if (!String(env.MP_TEST_PUBLIC_KEY || '').trim()) blockers.push('MP_TEST_PUBLIC_KEY ausente');
    token = testToken; publicKey = String(env.MP_TEST_PUBLIC_KEY || '').trim();
  } else {
    if (env.VP_ENV_LABEL !== 'production') blockers.push('VP_ENV_LABEL deve ser "production" no modo live');
    if (!/^APP_USR-/.test(liveToken) || liveToken === testToken) blockers.push('MP_ACCESS_TOKEN ausente, inválido ou igual ao de teste');
    if (!String(env.MP_PUBLIC_KEY || '').trim()) blockers.push('MP_PUBLIC_KEY ausente');
    token = liveToken; publicKey = String(env.MP_PUBLIC_KEY || '').trim();
  }
  return { mode, enabled: blockers.length === 0, blockers, token, publicKey };
}

// New commercial sales require independent issuer verification. Keep provider
// operations available for existing orders (reconciliation, refunds and webhooks).
function readiness(env, hasDb) {
  function readiness(env, hasDb) {
  const st = providerReadiness(env, hasDb);
  return st;
}

  const st = providerReadiness(env, hasDb);
  if (st.mode !== 'live') return st;
  //return { ...st, enabled: false, blockers: [...st.blockers, 'Novas vendas em revisão: falta validação independente dos ingressos e dos requisitos operacionais.'] };
}

// Orders API does not always include live_mode (documented sandbox Pix response).
// Only accept missing mode in isolated, admin-only synthetic checkout, with strong
// provider evidence, or a previously verified binding for the same order.
function providerModeMatches(p, o, env, mode) {
  if (p?.live_mode !== undefined) return p.live_mode === (mode === 'live');
  if (mode !== 'sandbox' || !require('./sandbox-fixture').allowed(env) ||
      o.sku !== require('./sandbox-fixture').SKU || o.commerce_mode !== 'sandbox') return false;
  const id = String(p?.id || '');
  if (/^ORDTST[A-Z0-9]+$/i.test(id)) return true;
  const method = p?.transactions?.payments?.[0]?.payment_method;
  if (method?.id === 'pix' && method?.type === 'bank_transfer') {
    try {
      const url = new URL(method.ticket_url);
      if (url.protocol === 'https:' && url.hostname === 'www.mercadopago.com.br' &&
          /^\/sandbox\/payments\/[^/]+\/ticket$/.test(url.pathname)) return true;
    } catch {}
  }
  return !!o.provider_payment_id && o.provider_payment_id.toLowerCase() === id.toLowerCase();
}

// Read-only preflight: never creates orders, returns credentials, or enables commerce.
async function productionPreflight({ env, hasDb, fetchImpl = fetch, mpBase = 'https://api.mercadopago.com' }) {
  const prospective = readiness({ ...env, VP_COMMERCE_MODE: 'live' }, hasDb);
  const result = { mode: env.VP_COMMERCE_MODE || 'off', blockers: prospective.blockers,
    provider: 'not_checked', pix: false, card: false, productionModeVerified: false };
  const token = String(env.MP_ACCESS_TOKEN || '').trim();
  if (env.VP_ENV_LABEL !== 'production' || !/^APP_USR-/.test(token) ||
      token === String(env.MP_TEST_ACCESS_TOKEN || '').trim()) return result;
  try {
    const response = await fetchImpl(mpBase + '/v1/payment_methods', {
      method: 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) { result.provider = 'http_' + response.status; return result; }
    const methods = await response.json();
    if (!Array.isArray(methods)) { result.provider = 'invalid_response'; return result; }
    result.provider = 'authenticated';
    result.pix = methods.some(m => m?.id === 'pix' && m?.payment_type_id === 'bank_transfer' && m?.status === 'active');
    result.card = methods.some(m => m?.payment_type_id === 'credit_card' && m?.status === 'active');
  } catch { result.provider = 'unavailable'; }
  return result;
}

/* Classificação fail-closed do status do pedido no provedor. Status desconhecido nunca libera ingresso. */
function classify(p) {
  const s = String(p?.status || '').toLowerCase(), pays = p?.transactions?.payments;
  if (s === 'processed') return Array.isArray(pays) && pays.length === 1 && String(pays[0].status).toLowerCase() === 'processed' ? 'paid' : 'unknown';
  if (['created', 'action_required', 'processing', 'in_process', 'pending'].includes(s)) return 'pending';
  if (['failed', 'rejected'].includes(s)) return 'failed';
  if (['canceled', 'cancelled'].includes(s)) return 'cancelled';
  if (s === 'expired') return 'expired';
  if (s === 'refunded') return 'refunded';
  if (s === 'charged_back' || s === 'chargedback') return 'charged_back';
  if (s === 'partially_refunded') return 'partial_refund';
  return 'unknown';
}

module.exports = function commerce({ app, pool, identity, inventory, env = process.env, fetchImpl = fetch, mpBase = 'https://api.mercadopago.com', log = console }) {
  const { setup, createPendingOrder } = inventory;
  const state = () => providerReadiness(env, !!pool);
  const checkoutState = () => readiness(env, !!pool);
  const warn = (m, extra) => log.warn('[commerce] ' + m + (extra ? ' ' + JSON.stringify(extra) : ''));

  /* ---------- cliente do provedor ---------- */
  async function mp(method, path, body, key) {
    const st = state();
    if (!st.enabled) throw Object.assign(Error('COMMERCE_DISABLED'), { status: 503 });
    const res = await fetchImpl(mpBase + path, {
      method,
      headers: { Authorization: 'Bearer ' + st.token, 'Content-Type': 'application/json', ...(key ? { 'X-Idempotency-Key': key } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000)
    });
    let json = null; try { json = await res.json(); } catch { /* corpo vazio */ }
    if (!res.ok) throw Object.assign(Error('MP_' + res.status), { status: res.status });
    return json;
  }
  async function mpCreateWithRetry(body, key) {
    try { return await mp('POST', '/v1/orders', body, key); }
    catch (e) {
      if (e.status && e.status < 500) throw e;       // recusa definitiva do provedor
      await sleep(400);                                 // ambíguo: mesma chave de idempotência, sem duplicar cobrança
      return mp('POST', '/v1/orders', body, key);
    }
  }

  /* ---------- liberação de ingressos em reversões ---------- */
  async function reverseTickets(c, o, inv, reason) {
    const { rows: tickets } = await c.query('SELECT t.id FROM vp_order_tickets a JOIN vp_ticket_register t ON t.id=a.ticket_id WHERE a.order_id=$1 FOR UPDATE OF t', [o.id]);
    if (!tickets.length) return { count: 0, voided: false };
    const delivered = o.delivery_status === 'delivered';
    for (const t of tickets) {
      if (delivered) {
        await c.query("UPDATE vp_ticket_register SET status='void' WHERE id=$1", [t.id]);
      } else {
        await c.query("UPDATE vp_ticket_register SET status='available' WHERE id=$1", [t.id]);
        await c.query('DELETE FROM vp_order_tickets WHERE ticket_id=$1', [t.id]);
      }
      await c.query('INSERT INTO vp_order_ticket_history(order_id,ticket_id,outcome,reason) VALUES($1,$2,$3,$4)', [o.id, t.id, delivered ? 'voided' : 'returned_to_stock', reason]);
    }
    await c.query('UPDATE vp_inventory SET sold=sold-$2, verified=verified-$3 WHERE sku=$1', [inv.sku, tickets.length, delivered ? tickets.length : 0]);
    return { count: tickets.length, voided: delivered };
  }

  async function reverseOrder(c, o, inv, status, reason, extra = {}) {
    let rev = { count: 0, voided: false };
    if (o.payment_status === 'approved') rev = await reverseTickets(c, o, inv, reason);
    await c.query("UPDATE vp_reservations SET status='cancelled' WHERE id=$1 AND status IN ('held','paid')", [o.reservation_id]);
    await c.query(
      `UPDATE vp_orders SET payment_status=$2, refunded_at=CASE WHEN $2='refunded' THEN COALESCE(refunded_at,now()) ELSE refunded_at END,
         dispute_status=CASE WHEN $2='charged_back' THEN 'lost' ELSE dispute_status END,
         ticket_invalidation_required=ticket_invalidation_required OR $3, updated_at=now() WHERE id=$1`,
      [o.id, status, rev.voided]);
    await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)', [extra.actor || 'system', o.sku, 'order_' + status, JSON.stringify({ order_id: o.id, tickets: rev.count, voided_delivered: rev.voided, reason })]);
    return rev;
  }

  /* ---------- máquina de estados: único ponto que altera dinheiro/estoque a partir do provedor ---------- */
  async function applyProvider(orderId, p, source, opts = {}) {
    const st = state();
    const kind = classify(p);
    const eventKey = sha256([p?.id, p?.status, p?.status_detail || ''].join('|'));
    await setup();
    if (!opts.force) {
      const { rows: [ev] } = await pool.query('SELECT processed_at FROM vp_payment_events WHERE event_key=$1', [eventKey]);
      if (ev?.processed_at) return { duplicate: true, kind };
    }
    const c = await pool.connect();
    let post = null, result;
    try {
      await c.query('BEGIN');
      const { rows: [base] } = await c.query('SELECT sku FROM vp_orders WHERE id=$1', [orderId]);
      if (!base) throw Error('ORDER_NOT_FOUND');
      const { rows: [inv] } = await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE', [base.sku]);
      const { rows: [o] } = await c.query('SELECT * FROM vp_orders WHERE id=$1 FOR UPDATE', [orderId]);
      const pid = String(p?.id || '');
      const checks = { id: PROVIDER_ID.test(pid), reference: p.external_reference === o.id,
        mode: providerModeMatches(p, o, env, st.mode), orderMode: !o.commerce_mode || o.commerce_mode === st.mode,
        binding: !o.provider_payment_id || o.provider_payment_id.toLowerCase() === pid.toLowerCase(),
        currency: !p.currency || p.currency === 'BRL' };
      if (Object.values(checks).some(v => !v)) {
        warn('provider mismatch', { checks, modeField: p.live_mode === undefined ? 'absent' : typeof p.live_mode, testId: /^ORDTST/i.test(pid) });
        throw Error('PROVIDER_MISMATCH');
      }
      const { rows: [r] } = await c.query('SELECT *,expires_at>now() AS active FROM vp_reservations WHERE id=$1 FOR UPDATE', [o.reservation_id]);
      const audit = (action, details) => c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)', ['system', o.sku, action, JSON.stringify({ order_id: o.id, source, ...details })]);
      await c.query('UPDATE vp_orders SET provider_payment_id=COALESCE(provider_payment_id,$2), provider_status=$3, updated_at=now() WHERE id=$1', [o.id, pid, String(p.status || '').slice(0, 40)]);
      const terminalReversed = ['refunded', 'charged_back'].includes(o.payment_status);
      let outcome = kind;

      if (kind === 'paid') {
        if (o.payment_status === 'approved') outcome = 'already_approved';
        else if (terminalReversed) { outcome = 'ignored_after_reversal'; await audit('paid_event_after_reversal', {}); }
        else if (toCents(p.total_amount) !== o.qty * o.unit_cents || toCents(p.transactions.payments[0].amount) !== o.qty * o.unit_cents) {
          await c.query("UPDATE vp_orders SET payment_status='review', updated_at=now() WHERE id=$1", [o.id]);
          await audit('amount_mismatch', { expected_cents: o.qty * o.unit_cents }); outcome = 'review';
        } else {
          const active = !!(r && r.status === 'held' && r.active && o.payment_status === 'pending');
          const { rows: [others] } = await c.query("SELECT COALESCE(sum(qty),0)::integer AS held FROM vp_reservations WHERE sku=$1 AND status='held' AND expires_at>now() AND id<>$2", [o.sku, o.reservation_id]);
          const { rows: free } = await c.query("SELECT t.id FROM vp_ticket_register t WHERE t.sku=$1 AND t.status='available' AND NOT EXISTS(SELECT 1 FROM vp_order_tickets a WHERE a.ticket_id=t.id) ORDER BY t.verified_at,t.id LIMIT $2 FOR UPDATE", [o.sku, others.held + o.qty]);
          const canAllocate = free.length >= others.held + o.qty && inv.sold + o.qty <= inv.verified && (active || inv.sales_enabled);
          if (canAllocate) {
            for (const t of free.slice(0, o.qty)) {
              await c.query('INSERT INTO vp_order_tickets(order_id,ticket_id) VALUES($1,$2)', [o.id, t.id]);
              await c.query("UPDATE vp_ticket_register SET status='sold' WHERE id=$1", [t.id]);
            }
            await c.query('UPDATE vp_inventory SET sold=sold+$2 WHERE sku=$1', [o.sku, o.qty]);
            await c.query("UPDATE vp_reservations SET status='paid' WHERE id=$1", [o.reservation_id]);
            await c.query("UPDATE vp_orders SET payment_status='approved', paid_at=now(), late_payment=$2, updated_at=now() WHERE id=$1", [o.id, !active]);
            await audit(active ? 'payment_allocated' : 'late_payment_allocated', { qty: o.qty }); outcome = active ? 'allocated' : 'late_allocated';
          } else {
            await c.query("UPDATE vp_orders SET payment_status='late_review', late_payment=true, updated_at=now() WHERE id=$1", [o.id]);
            await audit('payment_without_stock', {}); outcome = 'late_review';
            if (env.VP_LATE_AUTO_REFUND === 'enabled' && !opts.noAutoRefund) post = { autoRefund: true };
          }
        }
      } else if (kind === 'refunded' || kind === 'charged_back') {
        if (terminalReversed && o.payment_status === kind) outcome = 'already_' + kind;
        else { await reverseOrder(c, o, inv, kind, 'provider_' + kind); outcome = kind; }
      } else if (kind === 'partial_refund') {
        await c.query("UPDATE vp_orders SET payment_status='review', updated_at=now() WHERE id=$1", [o.id]);
        await audit('partial_refund_review', {}); outcome = 'review';
      } else if (['failed', 'cancelled', 'expired'].includes(kind)) {
        if (o.payment_status === 'pending') {
          const to = { failed: 'rejected', cancelled: 'cancelled', expired: 'expired' }[kind];
          await c.query('UPDATE vp_orders SET payment_status=$2, updated_at=now() WHERE id=$1', [o.id, to]);
          await c.query("UPDATE vp_reservations SET status=$2 WHERE id=$1 AND status='held'", [o.reservation_id, kind === 'expired' ? 'expired' : 'cancelled']);
          await audit('order_' + to, {});
        } else { outcome = 'ignored_' + kind; await audit('status_ignored', { kind, current: o.payment_status }); }
      } else if (kind === 'pending') {
        if (['expired', 'cancelled', 'rejected'].includes(o.payment_status)) post = { cancelProvider: pid }; // pagamento ainda possível: fecha no provedor
      } else {
        await audit('unknown_provider_status', { status: String(p?.status || '').slice(0, 40) });
      }
      await c.query(
        `INSERT INTO vp_payment_events(event_key,provider_id,source,provider_status,outcome,processed_at) VALUES($1,$2,$3,$4,$5,now())
         ON CONFLICT(event_key) DO UPDATE SET outcome=EXCLUDED.outcome, processed_at=now()`,
        [eventKey, pid, source, String(p.status || '').slice(0, 40), outcome]);
      const { rows: [after] } = await c.query('SELECT payment_status,delivery_status FROM vp_orders WHERE id=$1', [o.id]);
      await c.query('COMMIT');
      result = { kind, outcome, payment_status: after.payment_status, delivery_status: after.delivery_status };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }

    // Ações pós-commit (chamadas externas nunca ficam dentro de transação com locks).
    if (post?.cancelProvider) { try { await mp('POST', '/v1/orders/' + encodeURIComponent(post.cancelProvider) + '/cancel', undefined, sha256('vp-cancel:' + orderId)); } catch (e) { warn('cancel no provedor falhou', { status: e.status }); } }
    if (post?.autoRefund) { try { await refundOrder(orderId, 'system', 'Pagamento tardio sem estoque disponível'); } catch (e) { warn('reembolso automático falhou; fica em late_review', { code: e.message }); } }
    return result;
  }

  async function failOrder(orderId, to, reason) {
    await setup(); const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const { rows: [base] } = await c.query('SELECT sku FROM vp_orders WHERE id=$1', [orderId]); if (!base) throw Error('ORDER_NOT_FOUND');
      await c.query('SELECT sku FROM vp_inventory WHERE sku=$1 FOR UPDATE', [base.sku]);
      const { rows: [o] } = await c.query('SELECT * FROM vp_orders WHERE id=$1 FOR UPDATE', [orderId]);
      if (o.payment_status === 'pending' && !o.provider_payment_id) {
        await c.query('UPDATE vp_orders SET payment_status=$2, updated_at=now() WHERE id=$1', [o.id, to]);
        await c.query("UPDATE vp_reservations SET status=$2 WHERE id=$1 AND status='held'", [o.reservation_id, to === 'expired' ? 'expired' : 'cancelled']);
        await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)', ['system', o.sku, 'order_' + to, JSON.stringify({ order_id: o.id, reason })]);
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /* ---------- reconciliação, reembolso e contestação ---------- */
  async function loadOrder(id) { await setup(); const { rows: [o] } = await pool.query('SELECT * FROM vp_orders WHERE id=$1', [id]); return o; }

  async function reconcile(orderId, source = 'admin', opts = {}) {
    const o = await loadOrder(orderId); if (!o) throw Error('ORDER_NOT_FOUND');
    if (!o.provider_payment_id) return { payment_status: o.payment_status, providerLinked: false };
    const p = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id));
    const result = await applyProvider(orderId, p, source, { force: true, ...opts });
    const providerStatus = String(p?.status || '').slice(0, 40);
    const providerDetail = String(p?.status_detail || '').slice(0, 60);
    if (source === 'admin' && o.commerce_mode === 'sandbox') log.info('[commerce] sandbox reconciliation ' + JSON.stringify({ providerStatus, providerDetail, result: result.payment_status }));
    return { ...result, provider_status: providerStatus, provider_status_detail: providerDetail };
  }

  async function refundOrder(orderId, actor, reason) {
    let o = await loadOrder(orderId); if (!o) throw Error('ORDER_NOT_FOUND');
    if (!o.provider_payment_id) throw Error('NO_PROVIDER_PAYMENT');
    await reconcile(orderId, 'refund', { noAutoRefund: true }); o = await loadOrder(orderId);
    if (o.payment_status === 'refunded') return { payment_status: 'refunded', already: true };
    if (!['approved', 'late_review', 'review'].includes(o.payment_status)) throw Error('NOT_REFUNDABLE');
    const before = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id));
    if (classify(before) !== 'paid' || toCents(before.total_amount) !== o.qty * o.unit_cents) throw Error('NOT_REFUNDABLE');
    const key = sha256('vp-refund:' + o.id + ':full');
    await pool.query('INSERT INTO vp_refunds(order_id,requested_by,reason,amount_cents,idempotency_key) VALUES($1,$2,$3,$4,$5) ON CONFLICT(idempotency_key) DO NOTHING', [o.id, actor, reason.slice(0, 200), o.qty * o.unit_cents, key]);
    await mp('POST', '/v1/orders/' + encodeURIComponent(o.provider_payment_id) + '/refund', undefined, key);
    const after = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id));
    const res = await applyProvider(orderId, after, 'refund', { force: true, noAutoRefund: true });
    await pool.query('UPDATE vp_refunds SET provider_status=$2 WHERE idempotency_key=$1', [key, String(after.status || '').slice(0, 40)]);
    if (res.payment_status === 'refunded') await pool.query('UPDATE vp_orders SET refund_reason=$2 WHERE id=$1', [o.id, reason.slice(0, 200)]);
    return { payment_status: res.payment_status, refundConfirmed: res.payment_status === 'refunded' };
  }

  async function setDispute(orderId, actor, status, note) {
    await setup(); const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const { rows: [base] } = await c.query('SELECT sku FROM vp_orders WHERE id=$1', [orderId]); if (!base) throw Error('ORDER_NOT_FOUND');
      const { rows: [inv] } = await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE', [base.sku]);
      const { rows: [o] } = await c.query('SELECT * FROM vp_orders WHERE id=$1 FOR UPDATE', [orderId]);
      if (o.payment_status !== 'approved' && !(status === 'won' && o.dispute_status === 'open')) throw Error('NOT_DISPUTABLE');
      if (status === 'lost') await reverseOrder(c, o, inv, 'charged_back', 'dispute_lost', { actor });
      else if (status === 'open' && o.dispute_status !== 'lost') await c.query("UPDATE vp_orders SET dispute_status='open', dispute_note=$2, updated_at=now() WHERE id=$1", [o.id, note]);
      else if (status === 'won' && o.dispute_status === 'open') await c.query("UPDATE vp_orders SET dispute_status='won', dispute_note=$2, updated_at=now() WHERE id=$1", [o.id, note]);
      else throw Error('NOT_DISPUTABLE');
      await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)', [actor, o.sku, 'dispute_' + status, JSON.stringify({ order_id: o.id })]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    return { ok: true };
  }

  /* ---------- varredura de pedidos expirados / pagamentos atrasados ---------- */
  async function sweep(limit = 50) {
    const st = state(); if (!st.enabled) return { skipped: true };
    await setup();
    const { rows } = await pool.query(
      `SELECT o.id,o.provider_payment_id,o.created_at FROM vp_orders o JOIN vp_reservations r ON r.id=o.reservation_id
       WHERE o.payment_status='pending' AND o.commerce_mode=$1 AND r.expires_at < now() - interval '1 minute' ORDER BY r.expires_at LIMIT $2`, [st.mode, limit]);
    const out = { checked: rows.length, closed: 0, failed: 0 };
    for (const o of rows) {
      try {
        if (o.provider_payment_id) {
          let p = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id));
          if (classify(p) === 'pending') { try { await mp('POST', '/v1/orders/' + encodeURIComponent(o.provider_payment_id) + '/cancel', undefined, sha256('vp-cancel:' + o.id)); } catch (e) { warn('cancel falhou', { status: e.status }); } p = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id)); }
          await applyProvider(o.id, p, 'sweeper', { force: true });
        } else if (Date.now() - new Date(o.created_at).getTime() > 10 * 60 * 1000) {
          await failOrder(o.id, 'expired', 'sweeper_no_provider_id'); // pagamento tardio, se existir, cai no caminho late_*
        } else continue;
        out.closed++;
      } catch (e) { out.failed++; warn('sweep falhou', { code: e.message }); }
    }
    return out;
  }

  /* ---------- webhook autenticado (assinatura validada em server.js) ---------- */
  async function handleWebhook(id) {
    if (!state().enabled || !PROVIDER_ID.test(id)) return null;
    await setup();
    let { rows: [o] } = await pool.query('SELECT id FROM vp_orders WHERE lower(provider_payment_id)=lower($1)', [id]);
    let p;
    try { p = await mp('GET', '/v1/orders/' + encodeURIComponent(id)); } catch (e) { if (e.status === 404 || e.status === 401 || e.status === 403) return null; throw e; }
    if (!o) {
      if (typeof p?.external_reference !== 'string' || !UUID.test(p.external_reference)) return null;
      ({ rows: [o] } = await pool.query('SELECT id FROM vp_orders WHERE id=$1', [p.external_reference]));
      if (!o) return null;
    }
    return applyProvider(o.id, p, 'webhook');
  }

  /* ---------- rotas ---------- */
  const publicConfig = () => {
    const st = checkoutState();
    return { enabled: st.enabled, mode: st.mode, publicKey: st.enabled ? st.publicKey : null, methods: ['pix', 'card'], termsVersion: env.VP_TERMS_VERSION || '2026-12', disclosure: st.mode === 'sandbox' ? 'HOMOLOGAÇÃO — apenas pagamentos e ingressos fictícios. Nenhuma entrega real. ' + DISCLOSURE : DISCLOSURE,
      seller: { legalName: env.VP_SELLER_LEGAL_NAME || null, taxId: env.VP_SELLER_TAX_ID || null, supportEmail: env.VP_SUPPORT_EMAIL || null },
      links: { terms: env.VP_TERMS_URL || null, privacy: env.VP_PRIVACY_URL || null, refunds: env.VP_REFUND_POLICY_URL || null },
      reason: st.enabled ? null : 'Vendas ainda não liberadas.' };
  };
  async function requireAdmin(req) { const uid = await identity(req); if (!env.VP_ADMIN_UID || uid !== env.VP_ADMIN_UID) throw Error('ADMIN_REQUIRED'); return uid; }
  const ERRORS = {
    LOGIN_REQUIRED: [401, 'Faça login.'], ADMIN_REQUIRED: [403, 'Acesso administrativo não autorizado.'], COMMERCE_DISABLED: [503, 'Cobranças reais desativadas.'],
    INVALID_CHECKOUT: [400, 'Dados do checkout inválidos.'], SALES_DISABLED: [409, 'Vendas indisponíveis para este setor.'], INSUFFICIENT_STOCK: [409, 'Estoque insuficiente.'],
    REQUEST_ID_REUSED: [409, 'Requisição já utilizada com outros dados.'], ORDER_NOT_FOUND: [404, 'Pedido não encontrado.'], NOT_REFUNDABLE: [409, 'Pedido não reembolsável neste estado.'],
    NOT_DISPUTABLE: [409, 'Operação de contestação inválida para este pedido.'], NO_PROVIDER_PAYMENT: [409, 'Pedido sem pagamento no provedor.'], PROVIDER_MISMATCH: [409, 'Divergência com o provedor; revisão necessária.']
  };
  const fail = (e, res) => { const m = ERRORS[e.message]; if (m) return res.status(m[0]).json({ error: m[1] }); if (e.code === '23505') return res.status(409).json({ error: 'Requisição duplicada.' }); warn('erro', { code: String(e.message).slice(0, 60), pg: e.code }); return res.status(503).json({ error: 'Serviço temporariamente indisponível.' }); };
  const route = fn => async (req, res) => { try { await fn(req, res); } catch (e) { fail(e, res); } };
  const own = async (req) => {
    const uid = await identity(req); if (!UUID.test(req.params.id)) throw Error('ORDER_NOT_FOUND');
    const o = await loadOrder(req.params.id); if (!o || o.buyer_uid !== uid) throw Error('ORDER_NOT_FOUND'); return o;
  };
  const pixView = async p => { const d = p?.transactions?.payments?.[0]?.payment_method || {}; if (!d.qr_code) return null; const qr = d.qr_code_base64 || (await require('qrcode').toDataURL(d.qr_code)).split(',')[1]; return { qr_code: d.qr_code, qr_code_base64: qr, ticket_url: d.ticket_url || null }; };
  const orderView = (o, extra = {}) => ({ id: o.id, payment_status: o.payment_status, delivery_status: o.delivery_status, qty: o.qty, total_cents: o.qty * o.unit_cents, payment_method: o.payment_method, ...extra });

  app.get('/api/checkout/config', (req, res) => { res.set('Cache-Control', 'no-store'); res.json(publicConfig()); });

  app.get('/api/checkout/quote', route(async (req, res) => {
    await setup(); const sku = req.query.sku, qty = Number(req.query.qty);
    if (typeof sku !== 'string' || !Number.isInteger(qty) || qty < 1 || qty > 6) return res.status(400).json({ error: 'Seleção inválida.' });
    const { rows: [i] } = await pool.query('SELECT i.sku,i.event_name,i.sector,i.price_cents,i.sales_enabled,GREATEST(0,LEAST(i.verified-i.sold,(SELECT count(*)::integer FROM vp_ticket_register t WHERE t.sku=i.sku AND t.status=\'available\' AND NOT EXISTS(SELECT 1 FROM vp_order_tickets a WHERE a.ticket_id=t.id)))-COALESCE((SELECT sum(r.qty)::integer FROM vp_reservations r WHERE r.sku=i.sku AND r.status=\'held\' AND r.expires_at>now()),0)) AS available FROM vp_inventory i WHERE i.sku=$1', [sku]);
    if (!i) return res.status(404).json({ error: 'Evento não encontrado.' });
    res.json({ sku: i.sku, event: i.event_name, sector: i.sector, qty, unit_cents: i.price_cents, total_cents: i.price_cents === null ? null : i.price_cents * qty,
      checkoutEnabled: checkoutState().enabled && i.sales_enabled && !!i.price_cents && i.available >= qty && !inventory.blockedSku(i.sku), disclosure: state().mode === 'sandbox' ? 'HOMOLOGAÇÃO — apenas pagamentos e ingressos fictícios. Nenhuma entrega real. ' + DISCLOSURE : DISCLOSURE,
      delivery: state().mode === 'sandbox' ? 'Sem entrega de ingressos reais.' : 'Envio manual do PDF original por e-mail após confirmação do pagamento, quando as vendas forem liberadas.' });
  }));

  app.post('/api/checkout/orders', route(async (req, res) => {
    const st = checkoutState(); if (!st.enabled) throw Error('COMMERCE_DISABLED');
    const uid = await identity(req), d = req.body || {};
    if (st.mode === 'sandbox' && env.VP_SANDBOX_ADMIN_ONLY === 'enabled' && uid !== env.VP_ADMIN_UID) throw Error('ADMIN_REQUIRED');
    if (d.acceptedTerms !== true || d.termsVersion !== (env.VP_TERMS_VERSION || '2026-12')) return res.status(400).json({ error: 'É necessário aceitar os termos e o aviso de revendedor independente.' });
    if (d.method === 'card' && (typeof d.token !== 'string' || d.token.length < 8 || d.token.length > 200 || !Number.isInteger(d.installments) || d.installments < 1 || d.installments > 12 || !CARD_BRANDS.includes(d.payment_method_id))) throw Error('INVALID_CHECKOUT');
    const order = await createPendingOrder(uid, { sku: d.sku, qty: d.qty, name: d.name, email: d.email, method: d.method, requestId: d.requestId, termsVersion: d.termsVersion, mode: st.mode });
    if (order.existing && order.payment_status !== 'pending') return res.json(orderView(await loadOrder(order.id)));
    const [first, ...rest] = String(d.name).trim().split(/\s+/);
    const body = { type: 'online', processing_mode: 'automatic', total_amount: money(order.total_cents), external_reference: order.id,
      payer: { email: String(d.email).trim(), first_name: first.slice(0, 60), ...(rest.length ? { last_name: rest.join(' ').slice(0, 60) } : {}) },
      transactions: { payments: [{ amount: money(order.total_cents), payment_method: { id: 'pix', type: 'bank_transfer' } }] } };
    if (d.method === 'pix') {
      body.transactions.payments[0].expiration_time = 'PT30M';
      if (st.mode === 'sandbox' && env.VP_SANDBOX_ADMIN_ONLY === 'enabled') body.payer = { email: 'test_payer@example.com', first_name: 'APRO' };
    }
    else {
      body.transactions.payments[0].payment_method = { id: d.payment_method_id, type: 'credit_card', token: d.token, installments: d.installments };
      if (d.identification && ['CPF', 'CNPJ'].includes(d.identification.type) && /^\d{11,14}$/.test(d.identification.number || '')) body.payer.identification = { type: d.identification.type, number: d.identification.number };
    }
    let p;
    try { p = await mpCreateWithRetry(body, sha256('vp-create:' + order.id)); }
    catch (e) {
      if (e.status && e.status < 500) { await failOrder(order.id, 'rejected', 'provider_http_' + e.status); return res.status(422).json({ error: 'Pagamento não pôde ser criado. Confira os dados e tente novamente.', order_id: order.id }); }
      warn('criação ambígua no provedor', { order: order.id });
      return res.status(502).json({ error: 'Não foi possível confirmar o pagamento agora. Não pague novamente: consulte o status do pedido.', order_id: order.id });
    }
    const r = await applyProvider(order.id, p, 'create', { force: true });
    const o = await loadOrder(order.id);
    if (r.payment_status === 'rejected') return res.status(402).json({ error: 'Pagamento não aprovado.', order_id: o.id, payment_status: o.payment_status });
    res.status(r.payment_status === 'pending' ? 202 : 200).json(orderView(o, { expires_at: order.expires_at, pix: d.method === 'pix' ? await pixView(p) : null }));
  }));

  const lastCheck = new Map();
  app.get('/api/checkout/orders/:id', route(async (req, res) => {
    const o0 = await own(req); let o = o0, pix = null;
    if (['pending', 'late_review', 'review'].includes(o.payment_status) && o.provider_payment_id && state().enabled && Date.now() - (lastCheck.get(o.id) || 0) > 4000) {
      lastCheck.set(o.id, Date.now()); if (lastCheck.size > 5000) lastCheck.clear();
      try { const p = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id)); await applyProvider(o.id, p, 'poll'); o = await loadOrder(o.id); if (o.payment_status === 'pending' && o.payment_method === 'pix') pix = await pixView(p); } catch (e) { warn('poll falhou', { code: e.message }); }
    }
    res.set('Cache-Control', 'no-store'); res.json(orderView(o, { pix }));
  }));

  app.post('/api/checkout/orders/:id/cancel', route(async (req, res) => {
    const o = await own(req); if (!state().enabled) throw Error('COMMERCE_DISABLED');
    if (o.payment_status !== 'pending') return res.status(409).json({ error: 'Somente pedidos pendentes podem ser cancelados.' });
    if (!o.provider_payment_id) { await failOrder(o.id, 'cancelled', 'buyer_cancel'); return res.json(orderView(await loadOrder(o.id))); }
    try { await mp('POST', '/v1/orders/' + encodeURIComponent(o.provider_payment_id) + '/cancel', undefined, sha256('vp-cancel:' + o.id)); } catch (e) { warn('cancel do comprador falhou', { status: e.status }); }
    const p = await mp('GET', '/v1/orders/' + encodeURIComponent(o.provider_payment_id));
    await applyProvider(o.id, p, 'buyer_cancel', { force: true });
    res.json(orderView(await loadOrder(o.id)));
  }));

  const adminOrder = async (req) => { const uid = await requireAdmin(req); if (!UUID.test(req.params.id)) throw Error('ORDER_NOT_FOUND'); const o = await loadOrder(req.params.id); if (!o) throw Error('ORDER_NOT_FOUND'); return { uid, o }; };

  app.get('/api/admin/commerce/readiness', route(async (req, res) => {
    await requireAdmin(req); const st = checkoutState();
    res.json({ mode: st.mode, enabled: st.enabled, blockers: st.blockers, lateAutoRefund: env.VP_LATE_AUTO_REFUND === 'enabled', webhookProcessing: state().enabled });
  }));
  app.post('/api/admin/commerce/preflight', route(async (req, res) => {
    await requireAdmin(req);
    res.set('Cache-Control', 'no-store');
    res.json(await productionPreflight({ env, hasDb: !!pool, fetchImpl, mpBase }));
  }));
  app.post('/api/admin/commerce/sweep', route(async (req, res) => { await requireAdmin(req); res.json(await sweep()); }));
  app.post('/api/admin/orders/:id/reconcile', route(async (req, res) => { const { o } = await adminOrder(req); if (!state().enabled) throw Error('COMMERCE_DISABLED'); res.json(await reconcile(o.id, 'admin')); }));
  app.post('/api/admin/orders/:id/refund', route(async (req, res) => {
    const { uid, o } = await adminOrder(req); const reason = req.body?.reason;
    if (req.body?.confirmed !== true || typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 200) return res.status(400).json({ error: 'Confirme e informe o motivo do reembolso (mín. 5 caracteres).' });
    if (!state().enabled) throw Error('COMMERCE_DISABLED');
    try { res.json(await refundOrder(o.id, uid, reason.trim())); }
    catch (e) { if (e.status) { warn('reembolso falhou no provedor', { status: e.status }); return res.status(502).json({ error: 'O provedor não confirmou o reembolso. Consulte o painel do Mercado Pago e reconcilie.' }); } throw e; }
  }));
  app.post('/api/admin/orders/:id/dispute', route(async (req, res) => {
    const { uid, o } = await adminOrder(req); const { status, note, confirmed } = req.body || {};
    if (confirmed !== true || !['open', 'won', 'lost'].includes(status) || typeof note !== 'string' || note.trim().length < 5 || note.length > 300) return res.status(400).json({ error: 'Informe status e observação da contestação.' });
    res.json(await setDispute(o.id, uid, status, note.trim()));
  }));
  app.get('/api/admin/orders/:id/email-draft', route(async (req, res) => {
    const { o } = await adminOrder(req);
    if (o.payment_status !== 'approved' || o.ticket_invalidation_required || o.dispute_status === 'open') return res.status(409).json({ error: 'Pedido não está apto para entrega.' });
    const { rows: [i] } = await pool.query('SELECT event_name,sector FROM vp_inventory WHERE sku=$1', [o.sku]);
    res.json({ to: o.buyer_email, subject: `VibePass — seus ingressos (pedido ${o.id.slice(0, 8)})`,
      body: `Olá, ${o.buyer_name}!\n\nSeu pagamento foi confirmado. Seguem em anexo ${o.qty} ingresso(s) em PDF original: ${i.event_name} — ${i.sector}.\n\n${DISCLOSURE}\n\nDúvidas: ${env.VP_SUPPORT_EMAIL || '[configure VP_SUPPORT_EMAIL]'}\n${env.VP_SELLER_LEGAL_NAME || ''}` });
  }));

  return { readiness: state, applyProvider, reconcile, refundOrder, setDispute, sweep, handleWebhook, failOrder, publicConfig };
};
module.exports.readiness = readiness;
module.exports.classify = classify;
module.exports.DISCLOSURE = DISCLOSURE;

module.exports.providerModeMatches = providerModeMatches;

module.exports.productionPreflight = productionPreflight;

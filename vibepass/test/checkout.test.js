'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot, seedSector, resetAll, signWebhook, buy, cardBuy, ADMIN_UID } = require('./helpers');

// Captura de logs para provar que PII e dados de cartão não vazam.
const logs = [];
for (const m of ['log', 'info', 'warn', 'error']) console[m] = (...a) => { logs.push(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };

let app;
const A = { uid: ADMIN_UID };
test.before(async () => { app = await boot(); });
test.after(async () => { await app.close(); });

const fresh = async (count = 3, price_cents = 5000, sku = 'raro') => { await resetAll(app.pool); app.fake.calls.length = 0; app.fake.orders.clear(); app.fake.idem.clear(); app.fake.createCount = 0; app.fake.refundCalls = 0; app.fake.failedOnce = false; app.fake.live = false; await seedSector(app, sku, { count, price_cents }); };
const order = async id => (await app.pool.query('SELECT * FROM vp_orders WHERE id=$1', [id])).rows[0];
const inv = async (sku = 'raro') => (await app.pool.query('SELECT * FROM vp_inventory WHERE sku=$1', [sku])).rows[0];
const q1 = async (sql, p) => (await app.pool.query(sql, p)).rows[0];
const hook = async (providerId, opts) => app.api('POST', '/api/webhooks/mercadopago?data.id=' + providerId, { body: {}, headers: signWebhook(providerId, opts) });
const expire = id => app.pool.query("UPDATE vp_reservations SET expires_at=now()-interval '5 minutes' WHERE id=(SELECT reservation_id FROM vp_orders WHERE id=$1)", [id]);
const pixOrder = async (uid, over) => { const r = await buy(app, uid, over); assert.equal(r.status, 202, r.raw); return { id: r.json.id, pid: (await order(r.json.id)).provider_payment_id, res: r }; };
const payAndNotify = async (o) => { app.fake.pay(o.pid); const r = await hook(o.pid); assert.equal(r.status, 200, r.raw); return r; };
const invariants = async () => {
  const i = await inv();
  assert.ok(i.sold >= 0 && i.sold <= i.verified && i.verified <= i.declared, 'invariante sold<=verified<=declared');
  const sold = (await q1("SELECT count(*)::int n FROM vp_ticket_register WHERE sku='raro' AND status='sold'")).n;
  const linked = (await q1("SELECT count(*)::int n FROM vp_order_tickets a JOIN vp_ticket_register t ON t.id=a.ticket_id WHERE t.sku='raro' AND t.status='sold'")).n;
  assert.equal(i.sold, sold, 'sold do inventário = tickets vendidos');
  assert.equal(sold, linked, 'todo ticket vendido está ligado a exatamente um pedido');
  const dup = (await q1('SELECT count(*)::int n FROM (SELECT ticket_id FROM vp_order_tickets GROUP BY 1 HAVING count(*)>1) x')).n;
  assert.equal(dup, 0, 'nenhum ingresso atribuído duas vezes');
};

test('aviso de revendedor independente aparece na config e na cotação; reserva avulsa está desativada', async () => {
  await fresh();
  const cfg = (await app.api('GET', '/api/checkout/config')).json;
  assert.equal(cfg.enabled, true); assert.match(cfg.disclosure, /revendedor independente/i); assert.equal(cfg.seller.legalName, 'VibePass Teste LTDA');
  const qt = (await app.api('GET', '/api/checkout/quote?sku=raro&qty=2')).json;
  assert.equal(qt.total_cents, 10000); assert.equal(qt.checkoutEnabled, true); assert.match(qt.disclosure, /revendedor independente/i);
  assert.equal((await app.api('POST', '/api/inventory/reserve', { uid: 'u', body: { sku: 'raro', qty: 1 } })).status, 410);
});

test('preço e total vêm do banco: valores enviados pelo cliente são ignorados', async () => {
  await fresh(3, 5000);
  const r = await buy(app, 'u1', { qty: 2, unit_cents: 1, total_cents: 2, price: 0.01, total_amount: '0.02', amount: 1 });
  assert.equal(r.status, 202, r.raw); assert.equal(r.json.total_cents, 10000);
  assert.equal(app.fake.last().total_amount, '100.00'); assert.equal(app.fake.last()._body.transactions.payments[0].amount, '100.00');
  assert.equal((await order(r.json.id)).unit_cents, 5000);
  // alteração de preço no banco reflete no pedido seguinte (setor precisa ser fechado para editar)
  await app.api('POST', '/api/admin/inventory/raro/sales', { ...A, body: { enabled: false, confirmed: true } });
  await app.api('PATCH', '/api/admin/inventory/raro', { ...A, body: { declared: 3, price_cents: 7000 } });
  await app.api('POST', '/api/admin/inventory/raro/sales', { ...A, body: { enabled: true, confirmed: true } });
  const r2 = await buy(app, 'u2', { qty: 1, unit_cents: 1 }); assert.equal(r2.status, 202); assert.equal(app.fake.last().total_amount, '70.00');
});

test('aceite dos termos e validação de entrada', async () => {
  await fresh();
  assert.equal((await buy(app, 'u1', { acceptedTerms: false })).status, 400);
  assert.equal((await buy(app, 'u1', { termsVersion: 'antiga' })).status, 400);
  assert.equal((await buy(app, 'u1', { qty: 7 })).status, 400);
  assert.equal((await buy(app, 'u1', { qty: 0 })).status, 400);
  assert.equal((await buy(app, 'u1', { email: 'nao-e-email' })).status, 400);
  assert.equal((await buy(app, 'u1', { method: 'boleto' })).status, 400);
  assert.equal((await buy(app, 'u1', { sku: 'inexistente' })).status, 409);
  assert.equal((await buy(app, 'none')).status, 401);
  assert.equal((await cardBuy(app, 'u1', 'curto')).status, 400);
  assert.equal((await cardBuy(app, 'u1', 'tok_ok_000001', { installments: 13 })).status, 400);
  assert.equal((await cardBuy(app, 'u1', 'tok_ok_000001', { payment_method_id: 'bitcoin' })).status, 400);
  assert.equal((await q1('SELECT count(*)::int n FROM vp_orders')).n, 0);
  assert.equal(app.fake.calls.length, 0);
});

test('Pix ponta a ponta: pendente -> webhook assinado -> aprovado e ingresso atribuído; webhook repetido não duplica', async () => {
  await fresh();
  const o = await pixOrder('buyer-A');
  assert.ok(o.res.json.pix.qr_code); assert.equal(o.res.json.payment_status, 'pending');
  assert.equal(app.fake.last()._body.transactions.payments[0].payment_method.id, 'pix');
  assert.equal((await q1("SELECT status FROM vp_reservations WHERE id=$1", [(await order(o.id)).reservation_id])).status, 'held');
  assert.equal((await hook(o.pid)).status, 200); assert.equal((await order(o.id)).payment_status, 'pending', 'webhook com pagamento ainda pendente não aprova');
  const r = await payAndNotify(o);
  assert.equal(r.json.outcome, 'allocated');
  const ord = await order(o.id);
  assert.equal(ord.payment_status, 'approved'); assert.ok(ord.paid_at); assert.equal(ord.late_payment, false);
  assert.equal((await inv()).sold, 1); await invariants();
  const again = await hook(o.pid); assert.equal(again.json.outcome, 'duplicate');
  assert.equal((await inv()).sold, 1); await invariants();
  assert.equal((await q1('SELECT count(*)::int n FROM vp_payment_events')).n >= 2, true);
  const mine = await app.api('GET', '/api/checkout/orders/' + o.id, { uid: 'buyer-A' }); assert.equal(mine.json.payment_status, 'approved');
  assert.equal((await app.api('GET', '/api/checkout/orders/' + o.id, { uid: 'buyer-B' })).status, 404, 'outro comprador não vê o pedido');
  assert.equal((await app.api('GET', '/api/checkout/orders/' + o.id)).status, 401);
});

test('cartão aprovado: ingresso atribuído; token do cartão e e-mail nunca são gravados nem logados', async () => {
  await fresh();
  const r = await cardBuy(app, 'buyer-C', 'tok_ok_SECRETCARDTOKEN');
  assert.equal(r.status, 200, r.raw); assert.equal(r.json.payment_status, 'approved');
  assert.equal(app.fake.last()._body.transactions.payments[0].payment_method.token, 'tok_ok_SECRETCARDTOKEN', 'token foi ao provedor');
  assert.equal((await inv()).sold, 1); await invariants();
  const dump = JSON.stringify([(await app.pool.query('SELECT * FROM vp_orders')).rows, (await app.pool.query('SELECT * FROM vp_inventory_audit')).rows, (await app.pool.query('SELECT * FROM vp_payment_events')).rows]);
  assert.ok(!dump.includes('SECRETCARDTOKEN'), 'token não persistido');
  assert.ok(!JSON.stringify(logs).includes('SECRETCARDTOKEN'), 'token não logado');
  assert.ok(!JSON.stringify(logs).includes('maria@example.com'), 'e-mail do comprador não logado');
});

test('cartão recusado, recusa 4xx do provedor e falha ambígua liberam ou preservam a reserva corretamente', async () => {
  await fresh(2);
  let r = await cardBuy(app, 'u1', 'tok_fail_000001'); assert.equal(r.status, 402);
  assert.equal((await order(r.json.order_id)).payment_status, 'rejected');
  assert.equal((await q1("SELECT status FROM vp_reservations WHERE id=$1", [(await order(r.json.order_id)).reservation_id])).status, 'cancelled');
  r = await cardBuy(app, 'u1', 'tok_http400_00001'); assert.equal(r.status, 422);
  assert.equal((await order(r.json.order_id)).payment_status, 'rejected');
  assert.equal((await inv()).sold, 0);
  // estoque (2) continua totalmente disponível
  assert.equal((await buy(app, 'u2', { qty: 2 })).status, 202);
  // 500 persistente: resposta ambígua, pedido continua pendente (pode ter sido criado), sem aprovar nada
  await fresh(2);
  const before = app.fake.createCount || 0;
  r = await cardBuy(app, 'u1', 'tok_500_00000001'); assert.equal(r.status, 502); assert.match(r.json.error, /não pague novamente/i);
  assert.equal(app.fake.createCount - before, 2, 'uma tentativa + um retry com a mesma chave');
  const ord = await order(r.json.order_id); assert.equal(ord.payment_status, 'pending'); assert.equal((await inv()).sold, 0);
});

test('timeout/500 após criar no provedor: retry com a mesma chave de idempotência não duplica a cobrança', async () => {
  await fresh();
  const r = await cardBuy(app, 'u1', 'tok_500_created_once_1');
  assert.equal(r.status, 200, r.raw); assert.equal(app.fake.orders.size, 1, 'exatamente 1 pedido no provedor');
  assert.equal(r.json.payment_status, 'approved'); assert.equal((await inv()).sold, 1); await invariants();
});

test('idempotência por requestId: repetir a mesma requisição não cria segundo pedido nem segunda cobrança', async () => {
  await fresh();
  const requestId = crypto.randomUUID();
  const a = await buy(app, 'u1', { requestId }); const b = await buy(app, 'u1', { requestId });
  assert.equal(a.status, 202); assert.equal(b.status, 202); assert.equal(a.json.id, b.json.id);
  assert.equal((await q1('SELECT count(*)::int n FROM vp_orders')).n, 1); assert.equal(app.fake.orders.size, 1);
  assert.equal((await q1("SELECT count(*)::int n FROM vp_reservations")).n, 1);
  assert.equal((await buy(app, 'u1', { requestId, qty: 2 })).status, 409, 'mesmo requestId com dados diferentes');
  assert.equal((await buy(app, 'u2', { requestId })).status, 202, 'requestId é por comprador');
});

test('concorrência: 10 compradores simultâneos disputando 3 ingressos — nunca vende além do estoque', async () => {
  await fresh(3);
  const results = await Promise.all(Array.from({ length: 10 }, (_, n) => buy(app, 'conc-' + n)));
  const ok = results.filter(r => r.status === 202), no = results.filter(r => r.status === 409);
  assert.equal(ok.length, 3, results.map(r => r.status).join(',')); assert.equal(no.length, 7);
  assert.equal((await q1("SELECT COALESCE(sum(qty),0)::int n FROM vp_reservations WHERE status='held'")).n, 3);
  for (const r of ok) { const o = await order(r.json.id); await payAndNotify({ pid: o.provider_payment_id }); }
  assert.equal((await inv()).sold, 3); await invariants();
  assert.equal((await q1("SELECT count(*)::int n FROM vp_orders WHERE payment_status='approved'")).n, 3);
  // quantidades mistas: 3 ingressos, compradores de 2 -> só um consegue
  await fresh(3);
  const mixed = await Promise.all(Array.from({ length: 4 }, (_, n) => buy(app, 'mix-' + n, { qty: 2 })));
  assert.equal(mixed.filter(r => r.status === 202).length, 1);
});

test('pagamento concorrente em webhooks duplicados simultâneos aloca uma única vez', async () => {
  await fresh();
  const o = await pixOrder('u1'); app.fake.pay(o.pid);
  const rs = await Promise.all(Array.from({ length: 6 }, () => hook(o.pid)));
  assert.ok(rs.every(r => r.status === 200), rs.map(r => r.status).join(','));
  assert.equal((await inv()).sold, 1); await invariants();
  assert.equal((await q1('SELECT count(*)::int n FROM vp_order_tickets WHERE order_id=$1', [o.id])).n, 1);
});

test('pagamento atrasado SEM estoque: não atribui, fica em late_review; reembolso é idempotente (1 chamada ao provedor)', async () => {
  await fresh(1);
  const a = await pixOrder('late-A');
  await expire(a.id);
  const b = await pixOrder('late-B'); await payAndNotify(b);          // B compra o único ingresso depois do hold de A expirar
  assert.equal((await inv()).sold, 1);
  const r = await payAndNotify(a);                                     // A paga tarde
  assert.equal(r.json.outcome, 'late_review');
  const oa = await order(a.id); assert.equal(oa.payment_status, 'late_review'); assert.equal(oa.late_payment, true);
  assert.equal((await q1('SELECT count(*)::int n FROM vp_order_tickets WHERE order_id=$1', [a.id])).n, 0); assert.equal((await inv()).sold, 1); await invariants();
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 409, 'não entrega pedido sem ingresso');
  // reembolso admin
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true } })).status, 400);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/refund`, { uid: 'comum', body: { confirmed: true, reason: 'tentativa indevida' } })).status, 403);
  const rf = await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true, reason: 'Pagamento tardio sem estoque' } });
  assert.equal(rf.status, 200, rf.raw); assert.equal(rf.json.payment_status, 'refunded');
  const rf2 = await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true, reason: 'Pagamento tardio sem estoque' } });
  assert.equal(rf2.json.already, true); assert.equal(app.fake.refundCalls, 1, 'provedor recebeu um único reembolso');
  assert.equal((await order(a.id)).payment_status, 'refunded'); assert.equal((await order(b.id)).payment_status, 'approved');
  assert.equal((await q1('SELECT count(*)::int n FROM vp_refunds')).n, 1); await invariants();
});

test('pagamento atrasado COM estoque disponível: é alocado e marcado como late_payment', async () => {
  await fresh(2);
  const a = await pixOrder('late-A'); await expire(a.id);
  const r = await payAndNotify(a); assert.equal(r.json.outcome, 'late_allocated');
  const oa = await order(a.id); assert.equal(oa.payment_status, 'approved'); assert.equal(oa.late_payment, true);
  assert.equal((await inv()).sold, 1); await invariants();
});

test('pagamento atrasado com vendas desabilitadas e reserva expirada: não aloca (late_review)', async () => {
  await fresh(2);
  const a = await pixOrder('late-A'); await expire(a.id);
  await app.api('POST', '/api/admin/inventory/raro/sales', { ...A, body: { enabled: false, confirmed: true } });
  const r = await payAndNotify(a); assert.equal(r.json.outcome, 'late_review'); assert.equal((await inv()).sold, 0);
});

test('reembolso automático opcional de pagamento tardio sem estoque (VP_LATE_AUTO_REFUND) não entra em loop', async () => {
  await fresh(1); process.env.VP_LATE_AUTO_REFUND = 'enabled';
  try {
    const a = await pixOrder('late-A'); await expire(a.id); const b = await pixOrder('late-B'); await payAndNotify(b);
    await payAndNotify(a);
    assert.equal((await order(a.id)).payment_status, 'refunded'); assert.equal(app.fake.refundCalls, 1); assert.equal((await inv()).sold, 1); await invariants();
  } finally { delete process.env.VP_LATE_AUTO_REFUND; }
});

test('varredura: Pix expirado é cancelado no provedor, libera a reserva; pagamento posterior ao cancelamento cai no caminho de atraso', async () => {
  await fresh(2);
  const a = await pixOrder('sw-A'); await expire(a.id);
  const out = await app.mod.commerce.sweep(); assert.equal(out.closed, 1);
  assert.equal((await order(a.id)).payment_status, 'cancelled'); assert.equal(app.fake.orders.get(a.pid).status, 'canceled');
  assert.ok(app.fake.calls.some(c => c.path.endsWith('/cancel')));
  // anomalia: provedor registra pagamento mesmo após cancelamento -> não perde dinheiro nem estoque
  app.fake.force(a.pid, 'processed'); const w = await hook(a.pid);
  assert.equal(w.json.outcome, 'late_allocated'); assert.equal((await inv()).sold, 1); await invariants();
});

test('varredura: pedido sem id do provedor (criação ambígua) expira localmente após 10 min e não bloqueia estoque', async () => {
  await fresh(1);
  const r = await cardBuy(app, 'u1', 'tok_500_00000002'); assert.equal(r.status, 502);
  await expire(r.json.order_id);
  assert.equal((await app.mod.commerce.sweep()).closed, 0, 'ainda recente (<10 min): mantém para possível webhook');
  await app.pool.query("UPDATE vp_orders SET created_at=now()-interval '11 minutes' WHERE id=$1", [r.json.order_id]);
  assert.equal((await app.mod.commerce.sweep()).closed, 1); assert.equal((await order(r.json.order_id)).payment_status, 'expired');
  assert.equal((await buy(app, 'u2')).status, 202);
});

test('cancelamento pelo comprador: Pix pendente é cancelado no provedor e o estoque volta; pedido aprovado não cancela', async () => {
  await fresh(1);
  const a = await pixOrder('can-A');
  assert.equal((await app.api('POST', `/api/checkout/orders/${a.id}/cancel`, { uid: 'outro' })).status, 404);
  const c = await app.api('POST', `/api/checkout/orders/${a.id}/cancel`, { uid: 'can-A' }); assert.equal(c.status, 200); assert.equal(c.json.payment_status, 'cancelled');
  assert.equal(app.fake.orders.get(a.pid).status, 'canceled');
  const b = await pixOrder('can-B'); await payAndNotify(b);
  assert.equal((await app.api('POST', `/api/checkout/orders/${b.id}/cancel`, { uid: 'can-B' })).status, 409);
  assert.equal((await inv()).sold, 1); await invariants();
});

test('reembolso antes da entrega devolve o ingresso ao estoque; entrega após reembolso é bloqueada', async () => {
  await fresh(1);
  const a = await pixOrder('rf-A'); await payAndNotify(a);
  const rf = await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true, reason: 'Pedido do comprador' } });
  assert.equal(rf.status, 200, rf.raw); assert.equal(rf.json.payment_status, 'refunded');
  const i = await inv(); assert.equal(i.sold, 0); assert.equal(i.verified, 1);
  assert.equal((await q1("SELECT status FROM vp_ticket_register WHERE sku='raro'")).status, 'available');
  assert.equal((await q1('SELECT count(*)::int n FROM vp_order_ticket_history WHERE outcome=$1', ['returned_to_stock'])).n, 1);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 409);
  const again = await buy(app, 'rf-B'); assert.equal(again.status, 202, 'ingresso reembolsado pode ser revendido'); await invariants();
  assert.equal((await order(a.id)).refund_reason, 'Pedido do comprador');
});

test('reembolso após entrega: ingresso é invalidado (não volta ao estoque) e o painel exige ação no emissor', async () => {
  await fresh(2);
  const a = await pixOrder('rd-A'); await payAndNotify(a);
  const draft = await app.api('GET', `/api/admin/orders/${a.id}/email-draft`, A); assert.equal(draft.status, 200);
  assert.equal(draft.json.to, 'maria@example.com'); assert.match(draft.json.body, /revendedor independente/i); assert.match(draft.json.subject, /VibePass/);
  assert.equal((await app.api('GET', `/api/admin/orders/${a.id}/email-draft`, { uid: 'comum' })).status, 403);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 200);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 200, 'idempotente');
  const rf = await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true, reason: 'Evento cancelado' } }); assert.equal(rf.status, 200);
  const o = await order(a.id); assert.equal(o.ticket_invalidation_required, true); assert.equal(o.payment_status, 'refunded');
  assert.equal((await q1("SELECT status FROM vp_ticket_register WHERE id=(SELECT ticket_id FROM vp_order_tickets WHERE order_id=$1)", [a.id])).status, 'void');
  const i = await inv(); assert.equal(i.verified, 1, 'ingresso entregue e invalidado sai do estoque verificado'); assert.equal(i.sold, 0);
  const list = (await app.api('GET', '/api/admin/orders', A)).json.items.find(x => x.id === a.id); assert.equal(list.ticket_invalidation_required, true); assert.equal(list.payment_status, 'refunded');
  await invariants();
});

test('contestação (chargeback) vinda do provedor reverte o pedido e invalida ingressos entregues', async () => {
  await fresh(2);
  const a = await pixOrder('cb-A'); await payAndNotify(a);
  await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } });
  app.fake.force(a.pid, 'charged_back'); const w = await hook(a.pid); assert.equal(w.json.outcome, 'charged_back');
  const o = await order(a.id); assert.equal(o.payment_status, 'charged_back'); assert.equal(o.dispute_status, 'lost'); assert.equal(o.ticket_invalidation_required, true);
  assert.equal((await inv()).sold, 0); await invariants();
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/refund`, { ...A, body: { confirmed: true, reason: 'tentativa após chargeback' } })).status, 409);
});

test('contestação registrada pelo administrador: aberta bloqueia entrega; ganha libera; perdida reverte', async () => {
  await fresh(2);
  const a = await pixOrder('dp-A'); await payAndNotify(a);
  const dispute = (status, note = 'Contestação junto ao Mercado Pago') => app.api('POST', `/api/admin/orders/${a.id}/dispute`, { ...A, body: { confirmed: true, status, note } });
  assert.equal((await dispute('open')).status, 200);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 409);
  assert.equal((await app.api('GET', `/api/admin/orders/${a.id}/email-draft`, A)).status, 409);
  assert.equal((await dispute('won')).status, 200);
  assert.equal((await app.api('POST', `/api/admin/orders/${a.id}/delivered`, { ...A, body: { confirmed: true } })).status, 200);
  const b = await pixOrder('dp-B'); await payAndNotify(b);
  assert.equal((await app.api('POST', `/api/admin/orders/${b.id}/dispute`, { ...A, body: { confirmed: true, status: 'lost', note: 'Perdida na instância final' } })).status, 200);
  assert.equal((await order(b.id)).payment_status, 'charged_back'); assert.equal((await q1('SELECT count(*)::int n FROM vp_order_tickets WHERE order_id=$1', [b.id])).n, 0, 'ingresso não entregue volta ao estoque'); assert.equal((await inv()).sold, 1);
  assert.equal((await app.api('POST', `/api/admin/orders/${b.id}/dispute`, { uid: 'comum', body: { confirmed: true, status: 'open', note: 'indevida' } })).status, 403);
  assert.equal((await app.api('POST', `/api/admin/orders/${b.id}/dispute`, { ...A, body: { confirmed: true, status: 'open', note: 'depois de perdida' } })).status, 409);
  await invariants();
});

test('autenticação do webhook: assinatura inválida/ausente é rejeitada; id desconhecido e referência divergente não alteram nada', async () => {
  await fresh(2);
  const o = await pixOrder('wh-A'); app.fake.pay(o.pid);
  assert.equal((await app.api('POST', '/api/webhooks/mercadopago?data.id=' + o.pid, { body: {} })).status, 401);
  assert.equal((await app.api('POST', '/api/webhooks/mercadopago?data.id=' + o.pid, { body: {}, headers: signWebhook(o.pid, { secret: 'segredo-errado' }) })).status, 401);
  assert.equal((await app.api('POST', '/api/webhooks/mercadopago?data.id=' + o.pid, { body: {}, headers: { ...signWebhook(o.pid), 'x-request-id': 'outro' } })).status, 401, 'request-id adulterado');
  assert.equal((await order(o.id)).payment_status, 'pending');
  const unknown = 'ORDTST' + 'Z'.repeat(20); assert.equal((await hook(unknown)).status, 200);
  app.fake.force(o.pid, 'processed', { external_reference: crypto.randomUUID() });
  assert.equal((await hook(o.pid)).status, 200); assert.equal((await order(o.id)).payment_status, 'pending', 'external_reference divergente não aprova');
  assert.equal((await inv()).sold, 0);
});

test('divergências do provedor falham fechado: valor diferente, live_mode trocado e status desconhecido não liberam ingresso', async () => {
  await fresh(5);
  const a = await pixOrder('dv-A'); app.fake.pay(a.pid); const f = app.fake.orders.get(a.pid); f.total_amount = '1.00'; f.transactions.payments[0].amount = '1.00';
  await hook(a.pid); assert.equal((await order(a.id)).payment_status, 'review'); assert.equal((await q1('SELECT count(*)::int n FROM vp_order_tickets WHERE order_id=$1', [a.id])).n, 0);
  const b = await pixOrder('dv-B'); app.fake.pay(b.pid); app.fake.orders.get(b.pid).live_mode = true;
  await hook(b.pid); assert.equal((await order(b.id)).payment_status, 'pending', 'resposta live em ambiente sandbox é rejeitada');
  const c = await pixOrder('dv-C'); app.fake.force(c.pid, 'status_novo_do_provedor'); await hook(c.pid);
  assert.equal((await order(c.id)).payment_status, 'pending'); assert.ok((await q1("SELECT count(*)::int n FROM vp_inventory_audit WHERE action='unknown_provider_status'")).n >= 1);
  const d = await pixOrder('dv-D'); app.fake.pay(d.pid); app.fake.force(d.pid, 'partially_refunded'); await hook(d.pid); assert.equal((await order(d.id)).payment_status, 'review');
  assert.equal((await inv()).sold, 0); await invariants();
  // criação com live_mode trocado no retorno também não aprova
  app.fake.live = true; const e = await cardBuy(app, 'dv-E', 'tok_ok_000009'); assert.equal(e.status, 409);
  assert.equal((await inv()).sold, 0); app.fake.live = false;
});

test('administração: habilitar vendas exige conferência individual com transferência confirmada; setor bloqueado não habilita', async () => {
  await resetAll(app.pool);
  await app.api('PATCH', '/api/admin/inventory/fullface', { ...A, body: { declared: 2, price_cents: 10000 } });
  const h = n => crypto.createHash('sha256').update('ff' + n + crypto.randomUUID()).digest('hex');
  await app.api('POST', '/api/admin/inventory/fullface/pdfs', { ...A, body: { items: [{ hash: h(1), name: 'a.pdf' }, { hash: h(2), name: 'b.pdf' }] } });
  const sales = (sku = 'fullface') => app.api('POST', `/api/admin/inventory/${sku}/sales`, { ...A, body: { enabled: true, confirmed: true } });
  assert.equal((await sales()).status, 409, 'sem ingressos conferidos');
  const items = (await app.api('GET', '/api/admin/inventory/fullface/review', A)).json.items;
  const rev = (p, extra) => app.api('POST', `/api/admin/inventory/fullface/review/${p.id}`, { ...A, body: { decision: 'accepted', issuer: 'Emissor', reference: 'REF-' + crypto.randomUUID(), evidence: 'Conferência com o original em teste.', confirmed: true, ...extra } });
  assert.equal((await rev(items[0], {})).status, 400, 'sem confirmação de transferência permitida');
  assert.equal((await rev(items[0], { transferable: false })).status, 400);
  assert.equal((await rev(items[0], { transferable: true })).status, 200);
  assert.equal((await sales()).status, 409, 'ainda há PDF sem conferência');
  assert.equal((await rev(items[1], { transferable: true })).status, 200);
  assert.equal((await sales()).status, 200);
  assert.equal((await sales('shakira-front')).status, 409, 'setor bloqueado por regra de negócio');
  assert.equal((await app.api('POST', '/api/admin/inventory/fullface/sales', { uid: 'comum', body: { enabled: true, confirmed: true } })).status, 403);
  assert.equal((await app.api('POST', '/api/admin/inventory/fullface/sales', { ...A, body: { enabled: false } })).status, 400);
  assert.equal((await buy(app, 'u1', { sku: 'shakira-front' })).status, 409);
  // desabilitar fecha novas vendas
  await app.api('POST', '/api/admin/inventory/fullface/sales', { ...A, body: { enabled: false, confirmed: true } });
  assert.equal((await buy(app, 'u1', { sku: 'fullface' })).status, 409);
  assert.ok((await q1("SELECT count(*)::int n FROM vp_inventory_audit WHERE action IN ('sales_enabled','sales_disabled')")).n >= 2);
});

test('PII: logs do processo nunca contêm e-mail do comprador, nome ou tokens; lista admin só para administrador', async () => {
  await fresh(1);
  const o = await pixOrder('pii-A', { name: 'Fulano Sigiloso de Tal', email: 'sigiloso.pii@example.com' }); await payAndNotify(o);
  const all = JSON.stringify(logs);
  for (const s of ['sigiloso.pii@example.com', 'Fulano Sigiloso', FAKE(), 'whsec_test_']) assert.ok(!all.includes(s), 'vazou nos logs: ' + s);
  assert.equal((await app.api('GET', '/api/admin/orders', { uid: 'pii-A' })).status, 403);
  assert.equal((await app.api('GET', '/api/admin/orders')).status, 401);
  const adm = await app.api('GET', '/api/admin/orders', A); assert.equal(adm.json.items[0].buyer_email, 'sigiloso.pii@example.com');
  assert.equal(adm.headers['cache-control'], 'no-store');
  const pub = JSON.stringify((await app.api('GET', '/api/checkout/config')).json); assert.ok(!pub.includes('TEST-0000')); assert.ok(!pub.includes('whsec'));
  function FAKE() { return require('./helpers').FAKE_TOKEN; }
});

test('pagamento atrasado não rouba o ingresso segurado por outro comprador com reserva ativa', async () => {
  await fresh(1);
  const a = await pixOrder('steal-A'); await expire(a.id);
  const b = await pixOrder('steal-B');                      // B segura o único ingresso, ainda não pagou
  const r = await payAndNotify(a);                           // A paga tarde
  assert.equal(r.json.outcome, 'late_review', 'A não pode tomar o ingresso reservado para B');
  assert.equal((await order(a.id)).payment_status, 'late_review'); assert.equal((await inv()).sold, 0);
  const rb = await payAndNotify(b); assert.equal(rb.json.outcome, 'allocated');   // B ainda consegue concluir
  assert.equal((await order(b.id)).payment_status, 'approved'); assert.equal((await inv()).sold, 1); await invariants();
});

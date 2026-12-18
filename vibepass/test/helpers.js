'use strict';
/* Infraestrutura de testes. NUNCA usa credenciais reais:
 *  - o provedor é um servidor HTTP local falso (FakeMP) que só aceita o token de teste fictício abaixo;
 *  - o banco é um PostgreSQL local descartável (TEST_DATABASE_URL);
 *  - a identidade (Firebase) é injetada em memória e só existe com NODE_ENV=test fora do Render. */
const http = require('http');
const crypto = require('crypto');

const FAKE_TOKEN = 'TEST-0000000000000000-000000-fakefakefakefakefakefakefake-000000000';
const WEBHOOK_SECRET = 'whsec_test_' + 'a'.repeat(32);
const ADMIN_UID = 'admin-uid-test';

class FakeMP {
  constructor() { this.orders = new Map(); this.idem = new Map(); this.calls = []; this.live = false; this.refunds = new Set(); this.seq = 0; }
  start() {
    this.server = http.createServer((req, res) => {
      let raw = ''; req.on('data', d => raw += d); req.on('end', () => this.handle(req, res, raw ? JSON.parse(raw) : undefined));
    });
    return new Promise(r => this.server.listen(0, '127.0.0.1', () => { this.base = 'http://127.0.0.1:' + this.server.address().port; r(); }));
  }
  stop() { return new Promise(r => this.server.close(r)); }
  send(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }
  view(o) { return JSON.parse(JSON.stringify(o)); }
  handle(req, res, body) {
    this.calls.push({ method: req.method, path: req.url, key: req.headers['x-idempotency-key'] });
    if (req.headers.authorization !== 'Bearer ' + FAKE_TOKEN) return this.send(res, 401, { error: 'unauthorized' });
    const m = req.url.match(/^\/v1\/orders(?:\/([A-Z0-9]+))?(?:\/(cancel|refund))?$/);
    if (!m) return this.send(res, 404, { error: 'not_found' });
    const [, id, action] = m;
    if (req.method === 'POST' && !id) return this.create(req, res, body);
    const o = id && this.orders.get(id);
    if (!o) return this.send(res, 404, { error: 'not_found' });
    if (req.method === 'GET' && !action) return this.send(res, 200, this.view(o));
    if (req.method === 'POST' && action === 'cancel') {
      if (o.status !== 'action_required') return this.send(res, 400, { error: 'not_cancelable' });
      this.setStatus(o, 'canceled'); return this.send(res, 200, this.view(o));
    }
    if (req.method === 'POST' && action === 'refund') {
      if (o.status !== 'processed') return this.send(res, 400, { error: 'not_refundable' });
      this.refunds.add(req.headers['x-idempotency-key']); this.refundCalls = (this.refundCalls || 0) + 1;
      this.setStatus(o, 'refunded'); return this.send(res, 200, this.view(o));
    }
    this.send(res, 404, { error: 'not_found' });
  }
  setStatus(o, s) { o.status = s; o.transactions.payments[0].status = s; }
  create(req, res, body) {
    const key = req.headers['x-idempotency-key'];
    if (key && this.idem.has(key)) return this.send(res, 201, this.view(this.orders.get(this.idem.get(key))));
    const pm = body.transactions.payments[0].payment_method, token = pm.token || '';
    this.createCount = (this.createCount || 0) + 1;
    if (token.startsWith('tok_http400')) return this.send(res, 400, { error: 'invalid_card' });
    if (token.startsWith('tok_500_created_once') || token.startsWith('tok_500_once')) { /* tratado abaixo */ } else if (token.startsWith('tok_500')) return this.send(res, 500, { error: 'boom' });
    if (token.startsWith('tok_500_once') && !this.failedOnce) { this.failedOnce = true; return this.send(res, 500, { error: 'boom' }); }
    const id = 'ORDTST' + (++this.seq).toString().padStart(6, '0') + crypto.randomBytes(8).toString('hex').toUpperCase();
    const o = { id, status: 'action_required', status_detail: 'waiting_transfer', total_amount: body.total_amount, external_reference: body.external_reference, live_mode: this.live,
      transactions: { payments: [{ id: 'PAY' + id.slice(3), amount: body.transactions.payments[0].amount, status: 'action_required', payment_method: { id: pm.id, type: pm.type } }] }, _body: body };
    if (pm.id === 'pix') Object.assign(o.transactions.payments[0].payment_method, { qr_code: '000201PIXFAKE' + id, qr_code_base64: 'QkFTRTY0', ticket_url: 'https://fake.invalid/pix/' + id });
    else if (token.startsWith('tok_fail')) { o.status = 'failed'; o.status_detail = 'cc_rejected_other_reason'; o.transactions.payments[0].status = 'failed'; }
    else { this.setStatus(o, 'processed'); o.status_detail = 'accredited'; }
    this.orders.set(id, o); if (key) this.idem.set(key, id);
    if (token.startsWith('tok_500_created_once') && !this.failedOnce) { this.failedOnce = true; return this.send(res, 500, { error: 'boom_after_create' }); }
    this.send(res, 201, this.view(o));
  }
  // Controles do falso (simulam ações do mundo real do lado do provedor)
  pay(id) { const o = this.orders.get(id); this.setStatus(o, 'processed'); o.status_detail = 'accredited'; }
  force(id, status, extra = {}) { const o = this.orders.get(id); this.setStatus(o, status); Object.assign(o, extra); }
  last() { return [...this.orders.values()].pop(); }
}

function request(port, method, path, { uid, body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    request.n = (request.n || 0) + 1;
    const h = { 'X-Forwarded-For': `10.${(request.n >> 16) & 255}.${(request.n >> 8) & 255}.${request.n & 255}`, Origin: 'https://127.0.0.1:' + port, ...headers };
    if (uid) h.Authorization = 'Bearer ' + uid;
    if (data) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(data); }
    const req = http.request({ host: '127.0.0.1', port, method, path, headers: h }, res => {
      let raw = ''; res.on('data', d => raw += d); res.on('end', () => { let json = null; try { json = JSON.parse(raw); } catch { /* sem corpo JSON */ } resolve({ status: res.statusCode, json, raw, headers: res.headers }); });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}

function signWebhook(id, { secret = WEBHOOK_SECRET, rid = crypto.randomUUID(), ts = String(Date.now()) } = {}) {
  const v1 = crypto.createHmac('sha256', secret).update('id:' + id.toLowerCase() + ';request-id:' + rid + ';ts:' + ts + ';').digest('hex');
  return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': rid };
}

/* Sobe app + provedor falso. Cada arquivo de teste roda em processo próprio (node --test). */
async function boot(extraEnv = {}) {
  const db = process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:54329/vibepass_test';
  if (!/127\.0\.0\.1|localhost/.test(db)) throw new Error('Testes só rodam contra banco local.');
  const fake = new FakeMP(); await fake.start();
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_URL: db, VP_COMMERCE_MODE: 'sandbox', VP_ENV_LABEL: 'staging', VP_ADMIN_UID: ADMIN_UID,
    MP_TEST_ACCESS_TOKEN: FAKE_TOKEN, MP_TEST_PUBLIC_KEY: 'TEST-public-key-fake', MP_WEBHOOK_SECRET: WEBHOOK_SECRET, MP_API_BASE_TEST: fake.base,
    VP_SELLER_LEGAL_NAME: 'VibePass Teste LTDA', VP_SELLER_TAX_ID: '00.000.000/0001-91', VP_SUPPORT_EMAIL: 'suporte@vibepass.invalid',
    VP_TERMS_URL: 'https://vibepass.invalid/termos', VP_PRIVACY_URL: 'https://vibepass.invalid/privacidade', VP_REFUND_POLICY_URL: 'https://vibepass.invalid/reembolsos', VP_TERMS_VERSION: 'teste-1', ...extraEnv });
  delete process.env.MP_ACCESS_TOKEN; delete process.env.RENDER;
  for (const k of Object.keys(extraEnv)) if (extraEnv[k] === undefined) delete process.env[k];
  const mod = require('../server');
  mod.__setIdentity(async req => { const m = (req.get('authorization') || '').match(/^Bearer (.+)$/); if (!m || m[1] === 'none') throw Error('LOGIN_REQUIRED'); return m[1]; });
  const server = await new Promise(r => { const s = mod.app.listen(0, '127.0.0.1', () => r(s)); });
  const port = server.address().port;
  const api = (method, path, opts) => request(port, method, path, opts);
  await api('GET', '/api/inventory/status'); // força o setup do esquema
  return { mod, fake, port, api, server, pool: mod.pool,
    async close() { await new Promise(r => server.close(r)); await fake.stop(); await mod.pool.end(); } };
}

/* Prepara um setor vendável usando os fluxos administrativos reais (cadastro, conferência individual, habilitação). */
async function seedSector(t, sku, { price_cents = 5000, count = 3, declared = count } = {}) {
  const a = { uid: ADMIN_UID };
  await t.pool.query('UPDATE vp_inventory SET sales_enabled=false WHERE sku=$1', [sku]);
  let r = await t.api('PATCH', '/api/admin/inventory/' + sku, { ...a, body: { declared, price_cents } }); assert200(r, 'patch');
  const items = Array.from({ length: count }, (_, n) => ({ hash: crypto.createHash('sha256').update(sku + ':' + n + ':' + crypto.randomUUID()).digest('hex'), name: `ingresso-${n}.pdf` }));
  for (let i = 0; i < items.length; i += 15) { r = await t.api('POST', `/api/admin/inventory/${sku}/pdfs`, { ...a, body: { items: items.slice(i, i + 15) } }); assert200(r, 'pdfs'); }
  r = await t.api('GET', `/api/admin/inventory/${sku}/review`, a);
  for (const [n, p] of r.json.items.entries()) {
    const rr = await t.api('POST', `/api/admin/inventory/${sku}/review/${p.id}`, { ...a, body: { decision: 'accepted', issuer: 'Emissor Teste', reference: `REF-${sku}-${n}-${crypto.randomUUID()}`, evidence: 'Conferência de teste automatizado com original.', confirmed: true, transferable: true } });
    assert200(rr, 'review');
  }
  r = await t.api('POST', `/api/admin/inventory/${sku}/sales`, { ...a, body: { enabled: true, confirmed: true } }); assert200(r, 'enable');
}
function assert200(r, what) { if (r.status !== 200) throw new Error(`${what}: HTTP ${r.status} ${r.raw}`); }

const buy = (t, uid, over = {}) => t.api('POST', '/api/checkout/orders', { uid, body: { sku: 'raro', qty: 1, name: 'Maria da Silva', email: 'maria@example.com', method: 'pix', requestId: crypto.randomUUID(), acceptedTerms: true, termsVersion: 'teste-1', ...over } });
const cardBuy = (t, uid, token = 'tok_ok_000001', over = {}) => buy(t, uid, { method: 'card', token, installments: 1, payment_method_id: 'visa', ...over });

async function resetAll(pool) {
  await pool.query('TRUNCATE vp_order_ticket_history, vp_refunds, vp_payment_events, vp_order_tickets, vp_orders, vp_reservations, vp_pdf_reviews, vp_pdf_candidates, vp_ticket_register, vp_inventory_audit RESTART IDENTITY CASCADE');
  await pool.query('UPDATE vp_inventory SET verified=0, sold=0, sales_enabled=false');
}

module.exports = { resetAll, boot, seedSector, request, signWebhook, FakeMP, FAKE_TOKEN, WEBHOOK_SECRET, ADMIN_UID, buy, cardBuy, assert200 };

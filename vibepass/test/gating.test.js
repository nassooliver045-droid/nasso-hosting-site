'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readiness, classify } = require('../commerce');
const { boot, resetAll, buy, ADMIN_UID } = require('./helpers');

const base = { VP_ADMIN_UID: 'a', MP_WEBHOOK_SECRET: 's', VP_SELLER_LEGAL_NAME: 'x', VP_SELLER_TAX_ID: 'y', VP_SELLER_ADDRESS: 'test address', VP_SUPPORT_EMAIL: 'z@z.z', VP_TERMS_URL: 'u', VP_PRIVACY_URL: 'u', VP_REFUND_POLICY_URL: 'u' };

test('readiness: sem configuração ou modo off => bloqueado', () => {
  assert.equal(readiness({}, true).enabled, false);
  assert.equal(readiness({ VP_COMMERCE_MODE: 'off' }, true).enabled, false);
  assert.equal(readiness({ VP_COMMERCE_MODE: 'qualquer' }, true).enabled, false);
});

test('readiness live: exige token APP_USR diferente do de teste, rótulo production, chaves e confirmação operacional', () => {
  const live = { ...base, VP_COMMERCE_MODE: 'live', VP_ENV_LABEL: 'production', MP_ACCESS_TOKEN: 'APP_USR-real', MP_PUBLIC_KEY: 'APP_USR-pk' };
  assert.equal(readiness(live, true).enabled, false, 'sem validação independente deve bloquear');
  assert.ok(readiness(live, true).blockers.some(b => b.includes('validação independente')));
  assert.equal(readiness({ ...live }, true).enabled, false);
  assert.equal(readiness({ ...live, MP_TEST_ACCESS_TOKEN: 'APP_USR-real' }, true).enabled, false, 'token de teste igual ao de produção');
  assert.equal(readiness({ ...live, VP_ENV_LABEL: 'staging' }, true).enabled, false);
  assert.equal(readiness({ ...live, MP_ACCESS_TOKEN: 'TEST-123' }, true).enabled, false);
  assert.equal(readiness({ ...live }, false).enabled, false, 'sem banco');
  for (const k of Object.keys(base)) assert.equal(readiness({ ...live, [k]: '' }, true).enabled, false, k + ' ausente deve bloquear');
});

test('readiness sandbox: só em staging, nunca com token de produção', () => {
  const sb = { ...base, VP_COMMERCE_MODE: 'sandbox', VP_ENV_LABEL: 'staging', MP_TEST_ACCESS_TOKEN: 'TEST-abc', MP_TEST_PUBLIC_KEY: 'TEST-pk' };
  assert.equal(readiness(sb, true).enabled, true);
  assert.equal(readiness({...sb, VP_SELLER_LEGAL_NAME:'', VP_SELLER_TAX_ID:'', VP_SUPPORT_EMAIL:'', VP_TERMS_URL:'', VP_PRIVACY_URL:'', VP_REFUND_POLICY_URL:''}, true).enabled, true);
  assert.equal(readiness({ ...sb, VP_ENV_LABEL: 'production' }, true).enabled, false);
  assert.equal(readiness({ ...sb, MP_ACCESS_TOKEN: 'TEST-abc' }, true).enabled, false);
  assert.equal(readiness({ ...sb, MP_TEST_ACCESS_TOKEN: 'lixo' }, true).enabled, false);
});

test('classify: status desconhecido ou pagamento inconsistente nunca vira "paid"', () => {
  assert.equal(classify({ status: 'processed', transactions: { payments: [{ status: 'processed' }] } }), 'paid');
  assert.equal(classify({ status: 'processed', transactions: { payments: [{ status: 'in_process' }] } }), 'unknown');
  assert.equal(classify({ status: 'processed', transactions: { payments: [] } }), 'unknown');
  assert.equal(classify({ status: 'processed' }), 'unknown');
  assert.equal(classify({ status: 'algo_novo' }), 'unknown');
  assert.equal(classify({ status: 'refunded' }), 'refunded');
  assert.equal(classify({ status: 'charged_back' }), 'charged_back');
  assert.equal(classify({}), 'unknown');
});

let app;
test.before(async () => { app = await boot(); });
test.after(async () => { await app.close(); });
const withEnv = async (vars, fn) => { const old = {}; for (const k of Object.keys(vars)) { old[k] = process.env[k]; process.env[k] = vars[k]; } try { await fn(); } finally { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } } };

test('HTTP: com cobranças desligadas, nenhum checkout cria pedido nem chamada ao provedor', async () => {
  await resetAll(app.pool); app.fake.calls.length = 0;
  await withEnv({ VP_COMMERCE_MODE: 'off' }, async () => {
    assert.equal((await app.api('GET', '/api/checkout/config')).json.enabled, false);
    const r = await buy(app, 'comprador-1');
    assert.equal(r.status, 503);
    assert.equal((await app.pool.query('SELECT count(*)::int n FROM vp_orders')).rows[0].n, 0);
    assert.equal(app.fake.calls.length, 0, 'nenhuma chamada ao provedor');
    assert.equal((await app.api('POST', '/api/payments', { uid: 'comprador-1', body: {} })).status, 403, 'rota legada de cobrança real continua bloqueada');
    assert.equal((await app.api('GET', '/api/checkout/config')).json.publicKey, null);
    assert.equal(app.mod.commerce.readiness().enabled, false);
  });
});

test('HTTP: com token de produção igual ao de teste, o modo sandbox bloqueia', async () => {
  await withEnv({ MP_ACCESS_TOKEN: process.env.MP_TEST_ACCESS_TOKEN }, async () => {
    assert.equal(app.mod.commerce.readiness().enabled, false);
    assert.equal((await buy(app, 'comprador-1')).status, 503);
  });
});

test('HTTP: rotas administrativas comerciais exigem o UID de administrador', async () => {
  assert.equal((await app.api('GET', '/api/admin/commerce/readiness')).status, 401);
  assert.equal((await app.api('GET', '/api/admin/commerce/readiness', { uid: 'qualquer' })).status, 403);
  const ok = await app.api('GET', '/api/admin/commerce/readiness', { uid: ADMIN_UID });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.enabled, true); assert.equal(ok.json.mode, 'sandbox');
  assert.equal((await app.api('POST', '/api/admin/orders/00000000-0000-0000-0000-000000000000/refund', { uid: 'qualquer', body: { confirmed: true, reason: 'teste de acesso' } })).status, 403);
});

test('HTTP: cabeçalhos de segurança e origem inválida em POST', async () => {
  const r = await app.api('GET', '/healthz');
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal(r.headers['x-frame-options'], 'DENY');
  assert.ok(r.headers['strict-transport-security']);
  const bad = await app.api('POST', '/api/checkout/orders', { uid: 'u', body: {}, headers: { Origin: 'https://evil.example' } });
  assert.equal(bad.status, 403);
});


test('sandbox administrativo bloqueia criação por usuários externos', async () => {
  await withEnv({ VP_SANDBOX_ADMIN_ONLY: 'enabled' }, async () => {
    const r = await buy(app, 'comprador-sem-acesso');
    assert.equal(r.status,403);
  });
});


test('HTTP: pedido real permanece bloqueado mesmo com todas as chaves e dados presentes', async () => {
  await resetAll(app.pool); app.fake.calls.length = 0;
  await withEnv({ ...base, VP_COMMERCE_MODE: 'live', VP_ENV_LABEL: 'production', MP_ACCESS_TOKEN: 'APP_USR-live', MP_PUBLIC_KEY: 'APP_USR-pk' }, async () => {
    const config = await app.api('GET', '/api/checkout/config');
    assert.equal(config.json.enabled, false);
    assert.equal(config.json.publicKey, null);
    const quote = await app.api('GET', '/api/checkout/quote?sku=amore&qty=1');
    assert.equal(quote.status, 200); assert.equal(quote.json.checkoutEnabled, false);
    assert.equal((await buy(app, 'comprador-1')).status, 503);
    assert.equal((await app.pool.query('SELECT count(*)::int n FROM vp_orders')).rows[0].n, 0);
    assert.equal(app.fake.calls.length, 0);
  });
});

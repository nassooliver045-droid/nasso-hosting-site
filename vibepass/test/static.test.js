'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { boot } = require('./helpers');
let app;
test.before(async () => { app = await boot(); });
test.after(async () => { await app.close(); });

test('páginas continuam servidas e identificam o VibePass como revendedor independente', async () => {
  const home = await app.api('GET', '/'); assert.equal(home.status, 200);
  assert.match(home.raw, /Revendedor independente de ingressos/); assert.doesNotMatch(home.raw, /Guia independente de eventos/);
  assert.match(home.raw, /checkoutPreview/); assert.match(home.raw, /Consultar disponibilidade/); assert.doesNotMatch(home.raw, /Consultar valor no checkout/); assert.match(home.raw, /\/api\/checkout\/config/);
  const adm = await app.api('GET', '/admin'); assert.equal(adm.status, 200); assert.equal(adm.headers['cache-control'], 'no-store');
  assert.match(adm.raw, /Laboratório financeiro/, 'laboratório de testes preservado'); assert.match(adm.raw, /transferência/i);
});

test('nenhum segredo de servidor está embutido no código ou nas páginas', () => {
  const dir = path.join(__dirname, '..');
  const files = ['server.js', 'inventory.js', 'commerce.js', 'commerce-schema.js', 'index.html', 'admin.html'].map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
  for (const [f, txt] of files) {
    assert.doesNotMatch(txt, /APP_USR-[0-9]{8,}-[0-9]{4,}-[a-f0-9]{16,}/, f + ': token de acesso MP');
    assert.doesNotMatch(txt, /whsec_|-----BEGIN [A-Z ]*PRIVATE KEY-----/, f);
    assert.doesNotMatch(txt, /postgres(ql)?:\/\/[^'"\s]+:[^'"\s@]+@/, f + ': string de conexão com senha');
  }
  assert.equal(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8').includes('.env'), true);
});

test('layout/funcionalidades existentes: laboratório de teste e endpoints legados continuam presentes', async () => {
  const cfg = await app.api('GET', '/api/payments/config'); assert.equal(cfg.status, 200); assert.equal(cfg.json.mode, 'test');
  assert.equal((await app.api('GET', '/api/webhooks/mercadopago')).json.reachable, true);
  assert.equal((await app.api('GET', '/api/inventory/status')).json.connected, true);
  assert.equal((await app.api('POST', '/api/payments', { uid: 'u', body: {} })).status, 403);
  assert.equal((await app.api('GET', '/healthz')).raw, 'ok');
});


test('checkout e laboratório usam a API do próprio servidor, inclusive homologação', async () => {
  const home = await app.api('GET', '/');
  assert.match(home.raw, /<meta name="vp-api-host" content="same-origin">/);
  assert.match(home.raw, /VP_API_ORIGIN\+'\/\?checkoutPreview=/);
  assert.match(home.raw, /VP_API_ORIGIN\+'\/\?pagamento=teste/);
  assert.doesNotMatch(home.raw, /location\.hostname!==['"]vibepass-contas\.onrender\.com/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /<meta name="vp-api-host" content="static">/);
});

#!/usr/bin/env node
'use strict';
/* Verificação de contrato contra o SANDBOX REAL do Mercado Pago (Orders API).
 * Valida as suposições que commerce.js faz sobre a API: nomes de status, live_mode, expiration_time do Pix,
 * cancelamento e reembolso total. NÃO foi executado no ambiente de desenvolvimento deste repositório
 * (sem credenciais/rede). Rode em homologação:
 *
 *   MP_TEST_ACCESS_TOKEN=TEST-... MP_TEST_PUBLIC_KEY=TEST-... node scripts/provider-contract-check.js
 *
 * Recusa-se a rodar se MP_ACCESS_TOKEN (produção) estiver definido ou se o token não for de teste. */
const crypto = require('crypto');
const { classify } = require('../commerce');

const token = process.env.MP_TEST_ACCESS_TOKEN || '', pub = process.env.MP_TEST_PUBLIC_KEY || '';
if (process.env.MP_ACCESS_TOKEN) { console.error('Recusado: MP_ACCESS_TOKEN (produção) está definido neste ambiente.'); process.exit(2); }
if (!/^(TEST-|APP_USR-)/.test(token) || !pub) { console.error('Defina MP_TEST_ACCESS_TOKEN e MP_TEST_PUBLIC_KEY (credenciais de teste).'); process.exit(2); }

const results = []; const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? 'OK   ' : 'FALHA') + ' ' + name + (detail ? ' — ' + detail : '')); };
async function mp(method, path, body, key) {
  const r = await fetch('https://api.mercadopago.com' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(key ? { 'X-Idempotency-Key': key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({})); return { status: r.status, json: j };
}
const base = (ref, pm) => ({ type: 'online', processing_mode: 'automatic', total_amount: '10.00', external_reference: ref, payer: { email: 'test_user_123@testuser.com', first_name: 'APRO' }, transactions: { payments: [{ amount: '10.00', payment_method: pm }] } });

(async () => {
  // 1. Pix
  const ref1 = crypto.randomUUID();
  const body = base(ref1, { id: 'pix', type: 'bank_transfer' }); body.transactions.payments[0].expiration_time = 'PT30M';
  let r = await mp('POST', '/v1/orders', body, crypto.randomUUID());
  check('Pix: criação aceita expiration_time=PT30M', r.status >= 200 && r.status < 300, 'HTTP ' + r.status);
  const o = r.json; if (!o.id) { console.error('Sem id; abortando.'); process.exit(1); }
  check('Pix: live_mode === false com credencial de teste', o.live_mode === false);
  check('Pix: id começa com ORD', /^ORD[A-Z0-9]{10,64}$/i.test(o.id), o.id.slice(0, 8) + '…');
  check('Pix: external_reference devolvido igual ao enviado', o.external_reference === ref1);
  check('Pix: qr_code presente', !!o.transactions?.payments?.[0]?.payment_method?.qr_code);
  check('Pix: status inicial classificado como pending', classify(o) === 'pending', 'status=' + o.status + ' detail=' + o.status_detail);
  r = await mp('GET', '/v1/orders/' + o.id); check('GET /v1/orders/{id}', r.status === 200 && r.json.id === o.id);
  r = await mp('POST', '/v1/orders/' + o.id + '/cancel', undefined, crypto.randomUUID()); check('Cancelar Pix pendente', r.status >= 200 && r.status < 300, 'HTTP ' + r.status);
  r = await mp('GET', '/v1/orders/' + o.id); check('Após cancelar: classificado como cancelled', classify(r.json) === 'cancelled', 'status=' + r.json.status);

  // 2. Cartão aprovado (cartão de teste oficial) + reembolso total
  const t = await fetch('https://api.mercadopago.com/v1/card_tokens?public_key=' + encodeURIComponent(pub), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ card_number: '5031433215406351', security_code: '123', expiration_month: 11, expiration_year: 2030, cardholder: { name: 'APRO', identification: { type: 'CPF', number: '12345678909' } } }) }).then(x => x.json());
  check('Tokenização do cartão de teste', !!t.id);
  const ref2 = crypto.randomUUID();
  r = await mp('POST', '/v1/orders', base(ref2, { id: 'master', type: 'credit_card', token: t.id, installments: 1 }), crypto.randomUUID());
  check('Cartão: pedido processado e classificado como paid', classify(r.json) === 'paid', 'status=' + r.json.status + ' detail=' + r.json.status_detail);
  check('Cartão: live_mode === false', r.json.live_mode === false);
  const oid = r.json.id;
  r = await mp('POST', '/v1/orders/' + oid + '/refund', undefined, crypto.randomUUID()); check('Reembolso total aceito', r.status >= 200 && r.status < 300, 'HTTP ' + r.status);
  r = await mp('GET', '/v1/orders/' + oid); check('Após reembolso: classificado como refunded', classify(r.json) === 'refunded', 'status=' + r.json.status);
  const failed = results.filter(x => !x.ok); console.log(`\n${results.length - failed.length}/${results.length} verificações OK`); process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('Erro:', e.message); process.exit(1); });

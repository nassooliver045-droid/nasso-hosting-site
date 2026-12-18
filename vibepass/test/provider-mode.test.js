'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {providerModeMatches:matches}=require('../commerce');
const env={VP_SEED_SANDBOX:'enabled', VP_ENV_LABEL:'staging', VP_COMMERCE_MODE:'sandbox',VP_SANDBOX_ADMIN_ONLY:'enabled',VP_ADMIN_UID:'admin',VP_SANDBOX_DB_HOST:'localhost',DATABASE_URL:'postgres://localhost/test'};
const order={sku:'homologacao-teste',commerce_mode:'sandbox'};
const pix={id:'ORD01JP84C939T20S0P1DN382FQ6K',transactions:{payments:[{payment_method:{id:'pix',type:'bank_transfer',ticket_url:'https://www.mercadopago.com.br/sandbox/payments/123/ticket?hash=fake'}}]}};
test('Orders Pix sandbox documented shape with absent mode is accepted only for isolated fixtures',()=>{
  assert.equal(matches(pix,order,env,'sandbox'),true);
  assert.equal(matches({id:'ORDTST01EXAMPLE123'},order,env,'sandbox'),true);
  assert.equal(matches({...pix,live_mode:true},order,env,'sandbox'),false);
  assert.equal(matches(pix,order,{...env,MP_ACCESS_TOKEN:'APP_USR-production'},'sandbox'),false);
  assert.equal(matches(pix,{...order,sku:'raro'},env,'sandbox'),false);
  assert.equal(matches(pix,order,env,'live'),false);
  assert.equal(matches({id:pix.id},order,env,'sandbox'),false);
  assert.equal(matches({id:pix.id},{...order,provider_payment_id:pix.id},env,'sandbox'),true);
  assert.equal(matches({...pix,transactions:{payments:[{payment_method:{id:'pix',type:'bank_transfer',ticket_url:'https://www.mercadopago.com.br.evil.invalid/sandbox/payments/123/ticket'}}]}},order,env,'sandbox'),false);
});

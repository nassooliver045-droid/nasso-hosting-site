'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {productionPreflight}=require('../commerce');
const env={VP_COMMERCE_MODE:'off',VP_ENV_LABEL:'production',MP_ACCESS_TOKEN:'APP_USR-fake',MP_TEST_ACCESS_TOKEN:'APP_USR-other'};
test('preflight is read-only and redacted, even with checkout off',async()=>{
 const r=await productionPreflight({env,hasDb:true,fetchImpl:async(url,options)=>{
 assert.equal(url,'https://api.mercadopago.com/v1/payment_methods');assert.equal(options.method,'GET');assert.equal(options.body,undefined);assert.equal(options.redirect,'error');
 return {ok:true,json:async()=>[{id:'pix',payment_type_id:'bank_transfer',status:'active'},{id:'visa',payment_type_id:'credit_card',status:'active',secret:'never return'}]};
 }});
 assert.equal(r.mode,'off');assert.equal(r.provider,'authenticated');assert.equal(r.pix,true);assert.equal(r.card,true);assert.equal(r.productionModeVerified,false);assert.ok(r.blockers.some(x=>x.includes('validação independente')));assert.doesNotMatch(JSON.stringify(r),/APP_USR|never return/);assert.equal(env.VP_COMMERCE_MODE,'off');
});
test('preflight never uses staging/matching/unconfigured tokens',async()=>{
 for(const e of [{...env,VP_ENV_LABEL:'staging'},{...env,MP_TEST_ACCESS_TOKEN:env.MP_ACCESS_TOKEN},{...env,MP_ACCESS_TOKEN:''}]){
 let called=false;const r=await productionPreflight({env:e,hasDb:true,fetchImpl:async()=>{called=true;throw Error('unexpected')}});assert.equal(called,false);assert.equal(r.provider,'not_checked');
 }
});
test('preflight safely handles provider failures and inactive methods',async()=>{
 for(const [response,status] of [[{ok:false,status:401},'http_401'],[{ok:true,json:async()=>({error:'secret'})},'invalid_response']]){
 const r=await productionPreflight({env,hasDb:true,fetchImpl:async()=>response});assert.equal(r.provider,status);assert.equal(r.pix,false);assert.equal(r.card,false);assert.doesNotMatch(JSON.stringify(r),/secret/);
 }
 const r=await productionPreflight({env,hasDb:true,fetchImpl:async()=>({ok:true,json:async()=>[{id:'pix',payment_type_id:'bank_transfer',status:'deactive'}]})});assert.equal(r.pix,false);assert.equal(r.card,false);
});

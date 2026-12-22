'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {renderLegal,pages}=require('../legal');
test('three legal pages contain crosslinks and clearly indicate draft if seller is missing',()=>{
  for(const path of Object.keys(pages)){
    const html=renderLegal(path,{});
    assert.match(html,/Minuta para revisão/);
    assert.match(html,/noindex,nofollow/);
    for(const target of Object.keys(pages))assert.ok(html.includes('href="'+target+'"'));
  }
});
test('seller details are HTML escaped and no approval is inferred',()=>{
  const env={VP_ENV_LABEL:'production',VP_SELLER_LEGAL_NAME:'<script>alert(1)</script>',VP_SELLER_TAX_ID:'TEST',VP_SELLER_ADDRESS:'Test address',VP_SUPPORT_EMAIL:'test@example.com'};
  const html=renderLegal('/termos-de-uso',env);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/Minuta para revisão/);
  assert.doesNotMatch(renderLegal('/termos-de-uso',{...env,VP_LIVE_ACK:'I_CONFIRM_STAGING_TESTS_AND_OPERATIONS_COMPLETE'}),/Minuta para revisão/);
});

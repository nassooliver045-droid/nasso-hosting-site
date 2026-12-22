'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('../sandbox-fixture');
const host='localhost';
const env={VP_SEED_SANDBOX:'enabled',VP_ENV_LABEL:'staging',VP_COMMERCE_MODE:'sandbox',VP_SANDBOX_ADMIN_ONLY:'enabled',VP_ADMIN_UID:'admin',VP_SANDBOX_DB_HOST:host,DATABASE_URL:'postgres://localhost/test'};
test('synthetic fixture requires explicit isolated sandbox and rejects production',async()=>{
  assert.equal(fixture.allowed(env),true);
  for(const override of [{VP_ENV_LABEL:'production'},{VP_COMMERCE_MODE:'live'},{VP_SEED_SANDBOX:'off'},{VP_SANDBOX_ADMIN_ONLY:'off'},{MP_ACCESS_TOKEN:'APP_USR-fake'},{DATABASE_URL:'postgres://other/test'}]){
    const e={...env,...override};
    assert.equal(fixture.allowed(e),false);
    assert.equal(await fixture.seed({query(){throw Error('unexpected write')}},e),false);
  }
});
test('synthetic fixture is idempotent and writes exactly six explicitly fictional records',async()=>{
  let calls=[];
  const c={async query(sql,args){calls.push({sql,args});return {rowCount:1}}};
  assert.equal(await fixture.seed(c,env),true);
  assert.equal(calls.filter(x=>x.sql.includes('INSERT INTO vp_ticket_register')).length,6);
  assert.equal(calls.filter(x=>x.sql.includes('INSERT INTO vp_pdf_reviews')).length,6);
  assert.ok(calls.filter(x=>x.sql.includes('INSERT INTO vp_pdf_candidates')).every(x=>x.args[3].startsWith('FICTICIO')));
  assert.equal(await fixture.seed({async query(){return {rowCount:0}}},env),false);
});

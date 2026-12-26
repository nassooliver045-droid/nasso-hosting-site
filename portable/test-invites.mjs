import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createInviteStore} from './invite-store.mjs';
import {invitePages} from './invite-pages.mjs';
import {createNeonBridge} from './neon-auth.mjs';
import {remainingSlots,waitlistOpen,validEmail} from './invite-policy.mjs';
import {requestLimit} from './request-policy.mjs';
// Isolated SQLite adapter for SQL logic; production uses PostgreSQL advisory lock.
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('postgres/0010_beta_invites.sql','utf8'));
db.exec('CREATE TABLE auth_rate_limits(email TEXT,action TEXT,window_start INTEGER,count INTEGER,PRIMARY KEY(email,action,window_start));');
async function query(sql,args=[]){if(sql==='SELECT pg_advisory_xact_lock(74162029)')return {rows:[],rowCount:1};if(['BEGIN','COMMIT','ROLLBACK'].includes(sql)){db.exec(sql);return {rows:[],rowCount:0};}
 const vals=[];const converted=sql.replace(/\$(\d+)/g,(_,n)=>{vals.push(args[Number(n)-1]);return '?'});const stmt=db.prepare(converted);
 if(/^SELECT/i.test(sql)||/RETURNING/i.test(sql)){const rows=stmt.all(...vals);return {rows,rowCount:rows.length};}const r=stmt.run(...vals);return {rows:[],rowCount:r.changes};}
const pool={query,async connect(){return {query,release(){}}}};
const store=createInviteStore(pool,['owner@example.invalid','initial@example.invalid']);
assert.equal(await store.count(),2);assert.equal(await store.isAllowed('owner@example.invalid'),true);
assert.equal(await store.isAllowed('new@example.invalid'),false);
assert.equal(waitlistOpen(await store.settings()),false);
assert.equal((await store.request('new@example.invalid')).closed,true);
assert.equal((await store.saveSettings('',true)).ok,false);
const handle=invitePages(store,'owner@example.invalid'),origin='https://test.invalid';
const get=(p,a)=>handle(new Request(origin+p),a);
const post=(p,data,a)=>handle(new Request(origin+p,{method:'POST',body:new URLSearchParams(data)}),a);
assert.match(await (await get('/conheca')).text(),/autorizados/);
assert.equal((await get('/convite')).status,403);
assert.equal((await get('/admin/invites',{email:'other@example.invalid'})).status,403);
assert.equal((await post('/admin/invites',{action:'approve',email:'new@example.invalid'},{email:'owner@example.invalid'})).status,400);
assert.equal((await store.saveSettings('Responsável sintético',true)).ok,true);
assert.equal((await post('/convite',{email:'new@example.invalid',adult:'on',consent:'on'})).status,200);
assert.equal(await store.isAllowed('new@example.invalid'),false);
assert.equal((await post('/admin/invites',{action:'approve',email:'new@example.invalid',confirmed:'on'},{email:'owner@example.invalid'})).status,200);
assert.equal(await store.isAllowed('new@example.invalid'),true);
assert.equal(await store.count(),3);
const auth=createNeonBridge({origin,baseUrl:'https://auth.example.invalid',allowEmails:['owner@example.invalid'],additionalAllowed:e=>store.isAllowed(e)});
let calls=0;const original=globalThis.fetch;try{
 globalThis.fetch=async (url,opts)=>{calls++;return Response.json({user:{id:'test-id',email:'new@example.invalid',emailVerified:true}})};
 const form=email=>auth.handle(new Request(origin+'/auth/register',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin'},body:new URLSearchParams({email,password:'Synthetic-Test-1234'})}));
 assert.equal((await form('unknown@example.invalid')).status,403);assert.equal(calls,0);
 assert.equal((await form('new@example.invalid')).status,200);assert.equal(calls,1);
 assert.equal((await auth.account(new Request(origin,{headers:{cookie:'test=example'}}))).id,'test-id');
}finally{globalThis.fetch=original}
for(let i=0;i<17;i++)assert.equal((await store.decide('test'+i+'@example.invalid','approve')).ok,true);
assert.equal(await store.count(),20);assert.equal((await store.decide('overflow@example.invalid','approve')).ok,false);
assert.equal(await store.isAllowed('overflow@example.invalid'),false);
assert.equal(remainingSlots(['a','b'],['a','c']),17);assert.equal(validEmail('bad\n@example.invalid'),false);
assert.equal(requestLimit('/convite'),16384);assert.equal(requestLimit('/admin/invites'),16384);
assert.equal((await store.saveSettings('Responsável sintético',false)).ok,true);
assert.equal((await store.request('closed@example.invalid')).closed,true);
assert.equal(await store.isAllowed('new@example.invalid'),true);
console.log('PASS: landing and closed waitlist, consent, admin access, pending vs approved, dynamic auth, 20-slot cap, original invites preserved.');

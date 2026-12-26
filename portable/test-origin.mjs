import assert from 'node:assert/strict';
import {createNeonBridge} from './neon-auth.mjs';
const origin='https://vertice-beta.onrender.com';
const auth=createNeonBridge({origin,allowEmails:['teste@example.invalid'],baseUrl:'https://auth.example.invalid'});
const originalFetch=globalThis.fetch;let calls=0;
try{
 globalThis.fetch=async (url,options)=>{calls++;assert.equal(options.headers.get('origin'),origin);assert.equal(url,'https://auth.example.invalid/sign-up/email');return Response.json({user:{email:'teste@example.invalid',emailVerified:false}})};
 const post=(headers)=>auth.handle(new Request(origin+'/auth/register',{method:'POST',headers,body:new URLSearchParams({email:'teste@example.invalid',password:'Synthetic-Test-Only-1234'})}));
 const page=await auth.handle(new Request(origin+'/auth/register'));
 assert.equal(page.headers.get('referrer-policy'),'same-origin');
 for(const headers of [{origin,'sec-fetch-site':'same-origin'},{origin:'null','sec-fetch-site':'same-origin'},{'sec-fetch-site':'same-origin',referer:origin+'/auth/register'}]){
  const r=await post(headers);assert.equal(r.status,200);assert.match(await r.text(),/Confirme seu e-mail/);
 }
 assert.equal(calls,3);
 for(const headers of [{origin:'https://evil.example','sec-fetch-site':'same-origin'},{origin:'null','sec-fetch-site':'cross-site'},{origin:'null'},{},{origin,'sec-fetch-site':'cross-site'},{origin:'null','sec-fetch-site':'same-origin',referer:'https://evil.example/'}]){
  const r=await post(headers);assert.equal(r.status,403);assert.match(await r.text(),/Origem não autorizada/);
 }
 assert.equal(calls,3);
 console.log('PASS: cadastro same-origin, formulário legado e rejeição de origens externas/indeterminadas.');
}finally{globalThis.fetch=originalFetch}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import app from '../dist/server/index.js';
import {PUBLIC_ASSETS} from './request-policy.mjs';
import {landing} from './invite-pages.mjs';
import {sharedLanding} from './deep-links-v20.mjs';
import {createNeonBridge} from './neon-auth.mjs';
const origin='https://yourclips.invalid';
const request=path=>app.fetch(new Request(origin+path),{});
for(const path of ['/manifest.webmanifest','/yourclips.webmanifest']){
 assert(PUBLIC_ASSETS.has(path));
 const r=await request(path);assert.equal(r.status,200);
 assert.match(r.headers.get('cache-control'),/no-cache/);
 const m=await r.json();
 for(const key of ['id','scope','start_url'])assert.equal(m[key],'/');
 assert.equal(m.name,'YourClips');assert.equal(m.short_name,'YourClips');
 assert.deepEqual(m.icons.map(x=>x.src),['/yourclips-icon-v51-192.png','/yourclips-icon-v51-512.png']);
}
for(const [path,size] of [['/yourclips-icon-v51-192.png',192],['/yourclips-icon-v51-512.png',512],['/icon-192.png',192],['/icon-512.png',512],['/yourclips-icon-192.png',192],['/yourclips-icon-512.png',512],['/favicon.ico',192]]){
 assert(PUBLIC_ASSETS.has(path));const r=await request(path);assert.equal(r.status,200);
 assert.equal(r.headers.get('content-type'),'image/png');assert.match(r.headers.get('cache-control'),/no-cache/);
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),fs.readFileSync('worker/icon-'+size+'.png'));
}
const html=await(await request('/')).text();
assert.match(html,/<title>YourClips<\/title>/);assert.match(html,/href="\/yourclips.webmanifest"/);assert.match(html,/url\(\/yourclips-icon-v51-192.png\)/);
for(const path of ['/termos','/privacidade','/comunidade']){
 const body=await(await request(path)).text();assert.match(body,/yourclips-icon-v51-192.png/);assert.doesNotMatch(body,/Vértice|vértice/);
}
const land=await landing({public_registration:1,responsible_name:'a definir'}).text();
assert.match(land,/yourclips-icon-v51-192.png/);
const bridge=createNeonBridge({origin,baseUrl:'https://mock.invalid',allowEmails:[]});
const login=await (await bridge.handle(new Request(origin+'/auth/login'))).text();
assert.match(login,/yourclips-icon-v51-192.png/);assert.match(login,/YourClips/);
const share=sharedLanding('/?creator=nasso',true);assert.match(share.headers.get('content-security-policy'),/img-src 'self'/);assert.match(await share.text(),/yourclips-icon-v51-192.png/);
const sw=await(await request('/sw.js')).text();assert.match(sw,/YourClips/);assert.match(sw,/yourclips-icon-v51-192.png/);assert.doesNotMatch(sw,/Vértice|vértice/);
console.log('PASS V50: new icons, old cached URLs as compatible aliases, stable PWA identity, public pages and auth branding.');

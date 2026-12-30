import assert from 'node:assert/strict';
import fs from 'node:fs';
import {landing} from './invite-pages.mjs';
import {meaningfulName} from './invite-policy.mjs';
const read=path=>fs.readFileSync(path,'utf8');
const page=await landing({public_registration:1,responsible_name:'a definir'}).text();
assert.match(page,/<title>Conheça o YourClips/);
assert.match(page,/Criar conta grátis/);
assert.doesNotMatch(page,/Vértice|vértice/);
const shell=read('worker/app-shell.js');
const getAsset=new Function(shell+';return pwaAsset')();
const manifest=await getAsset('/manifest.webmanifest').json();
assert.equal(manifest.name,'YourClips — vídeos curtos');
assert.equal(manifest.short_name,'YourClips');
assert.equal(manifest.id,'/');
assert.equal(manifest.start_url,'/');
assert.equal(manifest.scope,'/');
for(const size of [192,512]){
 const img=fs.readFileSync('worker/icon-'+size+'.png');
 assert.equal(img.readUInt32BE(16),size);
 assert.equal(img.readUInt32BE(20),size);
}
for(const f of ['worker/ui.html','worker/immersive.js','worker/admin.html','worker/legal.js','worker/sw.js','portable/neon-auth.mjs','worker/creator-program-ui.js','portable/deep-links-v20.mjs']){
 assert.match(read(f),/YourClips|Your<span[^>]*>Clips/);
 assert.doesNotMatch(read(f),/Vértice|vértice/);
}
assert.equal(meaningfulName('YourClips'),false);
assert.equal(meaningfulName('Vértice Labs'),false);
assert.match(read('worker/sw.js'),/tag:'vertice-activity'/);
assert.match(read('portable/server.mjs'),/'x-vertice-release':'V49'/);
console.log('PASS V49: complete brand, PWA identity/URLs preserved, icon sizes and commercial safeguards.');

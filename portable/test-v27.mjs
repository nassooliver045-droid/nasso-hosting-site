import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('worker/immersive.js','utf8'),part=src.slice(src.indexOf('function v27SeekTarget'),src.indexOf('function clock'));
const f=new Function(part+';return v27SeekTarget')();
assert.equal(f(2,30,-5),0);assert.equal(f(28,30,5),30);assert.equal(f(10,30,5),15);assert.equal(f(10,NaN,5),null);assert.equal(f(10,0,5),null);assert.equal(f(10,30,Infinity),null);
for(const x of ['v27Fit','v27Back','v27Forward','verticeFit','player.style.objectFit=s.fit','jump(e.key'])assert(src.includes(x));
assert(src.includes("s.player.removeAttribute('src')"));console.log('PASS V27: bounded seek, metadata guard, persisted fit and player teardown.');

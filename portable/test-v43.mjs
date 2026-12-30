import assert from 'node:assert/strict';import fs from 'node:fs';
const s=fs.readFileSync('worker/editor-core.js','utf8')+'\nexport {v43FrameDimensions,v43FrameRect};';const {v43FrameDimensions:d,v43FrameRect:r}=await import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
assert.deepEqual(d(1920,1080,'720','vertical'),{width:720,height:1280});assert.deepEqual(d(1920,1080,'540','square'),{width:540,height:540});assert.deepEqual(d(720,1280,'360','horizontal'),{width:640,height:360});
assert.deepEqual(r(200,100,100,100,'contain'),{x:0,y:25,w:100,h:50});assert.deepEqual(r(200,100,100,100,'cover'),{x:-50,y:0,w:200,h:100});assert.throws(()=>r(0,100,100,100,'cover'));
const ui=fs.readFileSync('worker/editor-ui.js','utf8');assert(ui.includes('v43FrameDimensions'));assert(ui.includes('v43FrameRect'));assert(ui.includes("p.render=p.render||p.frame!=='original'"));console.log('PASS V43: aspect presets, fit/cover geometry and shared preview/export.');

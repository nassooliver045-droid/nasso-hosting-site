import assert from 'node:assert/strict';
import fs from 'node:fs';
const m=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker/editor-core.js','utf8')+'\nexport {editPlan,v11EditPlan,v11TextVisible,v11BufferedRatio,v11CaptionStyle,exportBitrate};').toString('base64'));
const base=m.editPlan(30,2,22,10,'gold','Legenda');
const p=m.v11EditPlan(base,{speed:2,position:'top',size:'large',style:'yellow',from:2,to:8});
assert.equal(p.outputDuration,10);assert.equal(p.cover,4);assert.equal(p.render,true);
assert.equal(m.v11TextVisible(p,4),false);assert.equal(m.v11TextVisible(p,6),true);assert.equal(m.v11TextVisible(p,19),false);
assert.equal(m.v11EditPlan(m.editPlan(20,0,20,4,'normal',''),{speed:.5}).cover,8);
assert.throws(()=>m.v11EditPlan(base,{speed:3}));
assert.throws(()=>m.v11EditPlan(m.editPlan(120,0,120,2,'normal',''),{speed:.5}));
assert.throws(()=>m.v11EditPlan(base,{speed:2,from:3,to:12}));
assert.equal(m.v11EditPlan(m.editPlan(10,0,10,.1,'normal',''),{}).render,false);
assert.equal(m.v11CaptionStyle('malicious'),'normal');
const ranges={length:2,start:i=>[0,6][i],end:i=>[4,9][i]};
assert.equal(m.v11BufferedRatio(ranges,10,7),.9);assert.equal(m.v11BufferedRatio(ranges,10,5),0);
assert.ok(m.exportBitrate(20,false,'720')>m.exportBitrate(20,false,'540'));
const worker=(await import('../dist/server/index.js')).default;
const app=await worker.fetch(new Request('https://vertice.invalid/',{headers:{'oai-authenticated-user-id':'test'}}),{});
assert.match(app.headers.get('permissions-policy'),/camera=\(self\), microphone=\(self\)/);
const anonymous=await worker.fetch(new Request('https://vertice.invalid/'),{});
assert.match(anonymous.headers.get('permissions-policy'),/camera=\(\), microphone=\(\)/);
const html=await app.text();
assert.match(html,/id="v11CameraMic">/);assert.doesNotMatch(html,/id="v11CameraMic" checked/);
assert.match(html,/v11StopTracks\(state.stream\)/);assert.match(html,/getUserMedia\(\{video:/);
assert.match(html,/v11CapturedFile\|\|/);assert.match(html,/data-caption-style/);
assert.match(html,/v11CameraReset\(\);v11CapturedFile=null/);
new Function(html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]);
console.log('PASS V11: final-time speed and cover, text timing, bitrate caps, actual buffered progress, scoped camera permissions, local selection and UI syntax.');

// Deterministic DOM/MediaRecorder harness: no physical camera, no network.
import vm from 'node:vm';
const nodes=new Map(),callbacks=new Map(),timers=new Map();let timerId=0,requestCount=0,clock=0,loaded=null,stops=0;
function node(id){if(!nodes.has(id)){const hidden=new Set(['v11CameraPanel','v11CameraUse','v11CameraStop'].includes(id)?['hidden']:[]);nodes.set(id,{id,open:id==='uploadDialog',checked:false,value:id==='v11CameraDuration'?'30':'',classList:{add:x=>hidden.add(x),remove:x=>hidden.delete(x),contains:x=>hidden.has(x),toggle(x,v){v?hidden.add(x):hidden.delete(x);}},pause(){},load(){},play:async()=>{},removeAttribute(){},textContent:''});}return nodes.get(id);}
function stream(){const track={readyState:'live',stop(){if(this.readyState!=='ended'){stops++;this.readyState='ended';}},addEventListener(){}};return {getTracks:()=>[track]};}
class Recorder{
 static isTypeSupported(){return true;}
 constructor(s){this.stream=s;this.state='inactive';}
 start(){this.state='recording';}
 stop(){if(this.state!=='recording')return;this.state='inactive';this.ondataavailable?.({data:new Blob(['fake'])});this.onstop?.();}
}
const context=vm.createContext({editNode:node,editorBusy:false,editor:null,document:{hidden:false,addEventListener:(n,f)=>callbacks.set(n,f)},window:{addEventListener:(n,f)=>callbacks.set(n,f)},navigator:{mediaDevices:{async getUserMedia(options){requestCount++;assert.equal(options.audio,false);return stream();}}},MediaRecorder:Recorder,performance:{now:()=>clock},URL:{createObjectURL:()=> 'blob:fake',revokeObjectURL(){}},Blob,File,repairWebmDuration:a=>new Uint8Array(a),exportBitrate:()=>100000,setInterval:f=>{timers.set(++timerId,f);return timerId;},clearInterval:id=>timers.delete(id),setTimeout:f=>{timers.set(++timerId,f);return timerId;},clearTimeout:id=>timers.delete(id),editorLoad:file=>{loaded=file;}});
vm.runInContext(fs.readFileSync('worker/camera-v11-ui.js','utf8'),context);
node('v11CameraOpen').onclick();assert.equal(requestCount,0);
await node('v11CameraStart').onclick();assert.equal(requestCount,1);
assert.equal(node('v11CameraCount').textContent,'3');
const tick=[...timers.values()][0];for(let i=0;i<3;i++){clock+=1000;tick();}
assert.equal(vm.runInContext('v11Camera.recorder.state',context),'recording');
clock+=1500;node('v11CameraStop').onclick();await new Promise(r=>setImmediate(r));
assert.equal(stops,1);assert.equal(node('v11CameraUse').classList.contains('hidden'),false);
node('v11CameraUse').onclick();assert.equal(loaded.type,'video/webm');assert.equal(node('file').required,false);
node('v11CameraOpen').onclick();await node('v11CameraStart').onclick();node('v11CameraCancel').onclick();assert.equal(stops,2);assert.equal(vm.runInContext('v11Camera',context),null);
console.log('PASS V11 camera lifecycle (mock): explicit permission, mic default off, countdown, stop tracks, local file, cancellation.');

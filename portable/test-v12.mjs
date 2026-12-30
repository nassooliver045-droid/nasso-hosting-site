import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('worker/timeline-v12-core.js','utf8');
const m=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {v12Plan,v12Fade,v12TextAt,v12Fit,V12_TEMPLATES};').toString('base64'));
const c=(id,from,to,volume=1)=>({id,duration:20,from,to,volume,size:1000});
const clips=[c('a',1,5,.4),c('b',2,8,.8)];
const cues=[{text:'Primeiro',from:0,to:4,position:'top',style:'yellow'},{text:'Segundo',from:4,to:9,position:'bottom',style:'boxed'}];
const opt={template:'vertical',transition:'black',quality:'540',audio:{offset:2,duration:10,volume:.35,size:2000}};
const p=m.v12Plan(clips,cues,opt);
assert.equal(p.total,10);assert.equal(p.width,540);assert.equal(p.height,960);
assert.deepEqual(p.segments.map(x=>[x.id,x.start,x.end]),[['a',0,4],['b',4,10]]);
assert.equal(p.audio.volume,.35);assert.equal(m.v12Fade(p,p.segments[0],0),0);assert.equal(m.v12Fade(p,p.segments[0],4),1);assert.equal(m.v12Fade(p,p.segments[1],4),1);assert.equal(m.v12Fade(p,p.segments[1],5),0);
assert.equal(m.v12TextAt(p,4).text,'Segundo');assert.equal(m.v12TextAt(p,9.5),null);
assert.equal(m.v12Plan(clips,[],{template:'square',quality:'360'}).height,360);
assert.deepEqual(m.v12Fit(1920,1080,540,960),{x:0,y:328.125,width:540,height:303.75});
assert.throws(()=>m.v12Plan(clips,[...cues,{text:'overlap',from:3,to:5}],opt));
assert.throws(()=>m.v12Plan([c('invalid',7,6)],[],opt));
assert.throws(()=>m.v12Plan(clips,[],{...opt,template:'__proto__'}));
assert.throws(()=>m.v12Plan(Array.from({length:7},(_,i)=>c(i,0,1)),[],opt));
assert.throws(()=>m.v12Plan([{...c('long',0,179),duration:180}],[],opt));
assert.throws(()=>m.v12Plan(clips,[],{...opt,audio:{...opt.audio,volume:2}}));
assert.throws(()=>m.v12Plan(clips,[],{...opt,audio:{...opt.audio,size:31*1024*1024}}));
assert.throws(()=>m.v12Plan([{...clips[0],size:120*1024*1024+1}],[],opt));
const worker=(await import('../dist/server/index.js')).default;
const html=await(await worker.fetch(new Request('https://vertice.invalid/'),{})).text();
for(const marker of ['v12ClipFile','v12AudioFile','v12Cues','v12Fullscreen','v12Export','yourclips-montagem.webm','v12Reset();v11CameraReset();'])assert(html.includes(marker));
new Function(html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]);
console.log('PASS V12: ordered trims, real timeline, fade boundaries, nonoverlapping texts, original templates, size/time caps, custom audio bounds, UI syntax.');

// Deterministic browser-media harness: exercises preview, multi-clip export, mixing and cleanup.
// The earlier ffmpeg editor test covers real WebM duration metadata; here recorder bytes are mocked.
import vm from 'node:vm';
const nodes=new Map(),medias=[],drawn=[],texts=[],played=[],revoked=[],tracks=[];
let clock=0,selected=null,busy=false,repairedDuration=0;
function node(id){if(!nodes.has(id)){const h=new Set();nodes.set(id,{id,value:'',innerHTML:'',classList:{add:x=>h.add(x),remove:x=>h.delete(x),contains:x=>h.has(x),toggle:(x,v)=>v?h.add(x):h.delete(x)},querySelectorAll:()=>[],addEventListener(){},getContext:()=>({save(){},restore(){},translate(){},scale(){},fillRect(){},drawImage(m){drawn.push(m.src);},measureText:s=>({width:s.length*10}),strokeText(){},fillText:s=>texts.push(s)}),captureStream:()=>({addTrack:t=>tracks.push(t),getTracks:()=>tracks}),textContent:''});}return nodes.get(id);}
class Media{constructor(kind){this.kind=kind;this.readyState=2;this.currentTime=0;this.duration=20;this.videoWidth=640;this.videoHeight=480;this.paused=true;this.ended=false;medias.push(this);}addEventListener(){}removeEventListener(){}play(){this.paused=false;played.push(this.src);return Promise.resolve();}pause(){this.paused=true;}removeAttribute(){this.src='';}load(){}}
class AudioCtx{constructor(){this.destination={};}resume(){return Promise.resolve();}createDynamicsCompressor(){return {connect(){}};}createGain(){return {gain:{value:1},connect(){}};}createMediaElementSource(){return {connect(){}};}createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[{stopped:false,stop(){this.stopped=true;}}]}};}close(){return Promise.resolve();}}
class Recorder{static isTypeSupported(){return true;}constructor(){this.state='inactive';}start(){this.state='recording';}stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['mock-video'])});this.onstop?.();}}
const ctx=vm.createContext({editNode:node,editorBusy:false,editor:null,editorSetBusy:value=>{busy=value;ctx.editorBusy=value;},editorLoad:f=>{selected=f;},v11CameraReset(){},v11CapturedFile:null,esc:v=>String(v),document:{hidden:false,fullscreenElement:null,addEventListener(){},createElement:kind=>new Media(kind)},window:{AudioContext:AudioCtx,MediaRecorder:Recorder,addEventListener(){}},MediaRecorder:Recorder,HTMLCanvasElement:class{captureStream(){}},AbortController,crypto,Blob,File,URL:{revokeObjectURL:u=>revoked.push(u)},performance:{now:()=>clock},setTimeout,clearTimeout,confirm:()=>true,requestAnimationFrame:fn=>setImmediate(()=>{clock+=100;for(const media of medias)if(!media.paused)media.currentTime+=.1;fn();}),cancelAnimationFrame:clearImmediate,editorSeek:async(m,t)=>{m.currentTime=t;},exportBitrate:()=>100000,repairWebmDuration:(a,t)=>{repairedDuration=t;return new Uint8Array(a);}});
vm.runInContext(fs.readFileSync('worker/editor-core.js','utf8')+'\n'+source+'\n'+fs.readFileSync('worker/timeline-v12-ui.js','utf8'),ctx);
// Replace only the EBML step for the mock recorder's non-media bytes.
vm.runInContext('repairWebmDuration=(a,t)=>{mockDuration(t);return new Uint8Array(a)}',Object.assign(ctx,{mockDuration:t=>{repairedDuration=t;}}));
node('v12Open').onclick();assert.equal(busy,true);
vm.runInContext(`v12Project.clips=[{id:'a',name:'a',url:'blob:a',duration:20,from:0,to:.5,volume:.8,size:1},{id:'b',name:'b',url:'blob:b',duration:20,from:0,to:.5,volume:.4,size:1}];v12Project.cues=[{id:'x',text:'Primeiro',from:0,to:.5,position:'top',style:'yellow'},{id:'y',text:'Segundo',from:.5,to:1,position:'bottom',style:'boxed'}];v12Project.audio={url:'blob:own',name:'Próprio',duration:10,offset:0,volume:.35,size:1};`,ctx);
await vm.runInContext('v12Run(false)',ctx);assert(played.includes('blob:own')&&played.includes('blob:a')&&played.includes('blob:b'));assert(drawn.includes('blob:a')&&drawn.includes('blob:b'));assert(texts.includes('Primeiro')&&texts.includes('Segundo'));
await vm.runInContext('v12Run(true)',ctx);
assert.equal(selected?.name,'yourclips-montagem.webm');assert.equal(node('file').required,false);assert.equal(busy,false);assert.equal(vm.runInContext('v12Project',ctx),null);assert(revoked.includes('blob:a')&&revoked.includes('blob:b')&&revoked.includes('blob:own'));assert(tracks.every(t=>t.stopped));assert(Math.abs(repairedDuration-1)<.5);assert(medias.every(m=>m.paused));
console.log('PASS V12 media harness: ordered playback, local audio, timed text, export selection and cleanup (simulated browser media).');

// Shared, pure editor validation and WebM duration metadata repair.
const EDIT_FILTERS={normal:'none',warm:'sepia(0.28) saturate(1.25)',cool:'saturate(0.85) hue-rotate(12deg)',mono:'grayscale(1)',vivid:'saturate(1.4) contrast(1.08)',soft:'contrast(.90) saturate(.85) brightness(1.08)',cinema:'contrast(1.18) saturate(.82)',gold:'sepia(.18) saturate(1.18) brightness(1.06)',night:'brightness(.86) contrast(1.16) saturate(.80)'};
function editPlan(duration,start,end,cover,filter,text){
 const d=Number(duration),a=Number(start),b=Number(end),c=Number(cover);
 if(!Number.isFinite(d)||d<=0||![a,b,c].every(Number.isFinite)||a<0||b>d+.01||b-a<.25||b-a>180.01||c<a||c>b)throw Error('Ajuste o recorte e a capa para um trecho de até 3 minutos.');
 const effect=Object.hasOwn(EDIT_FILTERS,filter)?filter:'normal',caption=String(text||'').trim().slice(0,80);
 return {start:a,end:Math.min(b,d),cover:Math.max(0,Math.min(c-a,b-a-.05)),filter:effect,text:caption,render:a>.01||b<d-.01||effect!=='normal'||!!caption};
}
// Aim below the upload cap with headroom for variable bitrate and container overhead.
function exportBitrate(seconds,compress=false,quality='auto'){
 const duration=Math.max(.25,Number(seconds)||180),budget=Math.floor(28*1024*1024*8/duration)-96000;
 const cap=quality==='360'?450000:quality==='540'?900000:quality==='720'?1800000:compress?850000:1300000;
 return Math.max(200000,Math.min(cap,budget));
}
function exportDimensions(width,height,quality='auto'){
 const shortEdge=quality==='360'?360:quality==='540'?540:720;
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<2||height<2)throw Error('Resolução inválida.');
 const scale=Math.min(1,shortEdge/Math.min(width,height),(shortEdge*16/9)/Math.max(width,height),Math.sqrt((shortEdge*shortEdge*16/9)/(width*height)));
 return {width:Math.max(2,Math.floor(width*scale/2)*2),height:Math.max(2,Math.floor(height*scale/2)*2)};
}
function coverAt(value,duration){const n=value===null||value===undefined||value==='' ? .1 : Number(value);return Number.isFinite(n)&&n>=0?Math.min(n,Math.max(0,(Number.isFinite(duration)?duration:180)-.05)):.1;}
function ebmlRead(bytes,at,id=false){
 let mask=128,n=1;while(n<=8&&!(bytes[at]&mask)){mask>>=1;n++}if(n>8||at+n>bytes.length)throw Error('WebM inválido.');
 let v=BigInt(id?bytes[at]:bytes[at]&(mask-1));for(let i=1;i<n;i++)v=(v<<8n)|BigInt(bytes[at+i]);
 return {n,value:Number(v),unknown:!id&&v===(1n<<BigInt(7*n))-1n};
}
function ebmlSize(n){for(let len=1;len<=8;len++)if(BigInt(n)<(1n<<BigInt(7*len))-1n){let v=BigInt(n)|(1n<<BigInt(7*len)),a=new Uint8Array(len);for(let i=len-1;i>=0;i--){a[i]=Number(v&255n);v>>=8n;}return a;}throw Error('WebM grande demais.');}
function joinBytes(parts){const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){a.set(p,at);at+=p.length}return a;}
function repairWebmDuration(data,seconds){
 const bytes=data instanceof Uint8Array?data:new Uint8Array(data);
 const parse=(at,limit)=>{const id=ebmlRead(bytes,at,true),size=ebmlRead(bytes,at+id.n);const begin=at+id.n+size.n,end=size.unknown?limit:begin+size.value;if(end>limit||end<begin)throw Error('WebM inválido.');return {id:id.value,at,begin,end,idLen:id.n,sizeLen:size.n,unknown:size.unknown};};
 let seg;for(let p=0;p<bytes.length;){const e=parse(p,bytes.length);if(e.id===0x18538067){seg=e;break;}p=e.end;}
 if(!seg)throw Error('Não foi possível preparar o vídeo editado.');
 let info,scale=1000000;
 const prefix=[];for(let p=seg.begin;p<seg.end;){const e=parse(p,seg.end);if(e.id===0x1549a966){info=e;break;}if(e.unknown)break;if(e.id!==0x114d9b74)prefix.push(bytes.slice(e.at,e.end));p=e.end;}
 if(!info||info.unknown)throw Error('Metadados WebM indisponíveis.');
 const contents=[];for(let p=info.begin;p<info.end;){const e=parse(p,info.end);if(e.id===0x2ad7b1){scale=0;for(let k=e.begin;k<e.end;k++)scale=scale*256+bytes[k];}if(e.id!==0x4489)contents.push(bytes.slice(e.at,e.end));p=e.end;}
 if(!(seconds>0&&seconds<=180.01&&scale>0))throw Error('Duração do vídeo editado inválida.');
 const d=new Uint8Array(11);d.set([0x44,0x89,0x88]);new DataView(d.buffer).setFloat64(3,seconds*1e9/scale);
 // Use unknown-size Segment. Omit pre-Info seek offsets invalidated by the rewrite;
 // MediaRecorder's streaming WebM does not depend on seek tables.
 const body=joinBytes([...contents,d]);return joinBytes([bytes.slice(0,seg.at+seg.idLen),Uint8Array.of(0xff),...prefix,bytes.slice(info.at,info.at+info.idLen),ebmlSize(body.length),body,bytes.slice(info.end,seg.end)]);
}

// V11: all edit timing is expressed on the original source except overlay in/out, which is on the final timeline.
const V11_SPEEDS=[.5,.75,1,1.25,1.5,2];
const V11_STYLES={outline:{fill:'#ffffff',stroke:'#111111',box:false},yellow:{fill:'#ffe652',stroke:'#111111',box:false},boxed:{fill:'#ffffff',stroke:'#111111',box:true},light:{fill:'#16191d',stroke:'#ffffff',box:true}};
function v11EditPlan(base,settings={}){
 const speed=Number(settings.speed??1);if(!V11_SPEEDS.includes(speed))throw Error('Velocidade inválida.');
 const outputDuration=(base.end-base.start)/speed;
 if(!Number.isFinite(outputDuration)||outputDuration<.25||outputDuration>180.01)throw Error('Ajuste o recorte ou a velocidade: o vídeo final deve ter até 3 minutos.');
 const position=['top','center','bottom'].includes(settings.position)?settings.position:'bottom';
 const size=['small','medium','large'].includes(settings.size)?settings.size:'medium';
 const style=Object.hasOwn(V11_STYLES,settings.style)?settings.style:'outline';
 const from=Number(settings.from??0),to=settings.to==null||settings.to===''?outputDuration:Number(settings.to);
 if(base.text&&(!Number.isFinite(from)||!Number.isFinite(to)||from<0||to<=from||to>outputDuration+.01))throw Error('O intervalo do texto precisa estar dentro do vídeo final.');
 return {...base,speed,outputDuration,cover:base.cover/speed,position,size,style,textFrom:base.text?from:0,textTo:base.text?Math.min(to,outputDuration):outputDuration,render:base.render||speed!==1};
}
function v11TextVisible(plan,currentTime){const time=(currentTime-plan.start)/(plan.speed||1);return !!plan.text&&time>=plan.textFrom-.015&&time<=plan.textTo+.015;}
function v11BufferedRatio(ranges,duration,current){
 if(!ranges||!Number.isFinite(duration)||duration<=0)return 0;
 for(let i=0;i<ranges.length;i++)if(current>=ranges.start(i)-.15&&current<=ranges.end(i)+.15)return Math.max(0,Math.min(1,ranges.end(i)/duration));
 return 0;
}

function v11CaptionStyle(value){return ['normal','contrast','large'].includes(value)?value:'normal';}

// V43: local framing presets, shared between preview and final export.
function v43FrameDimensions(w,h,quality,frame){
 if(!['vertical','square','horizontal'].includes(frame))return exportDimensions(w,h,quality);
 const edge=quality==='360'?360:quality==='540'?540:720;
 return frame==='vertical'?{width:edge,height:Math.floor(edge*16/9/2)*2}:frame==='horizontal'?{width:Math.floor(edge*16/9/2)*2,height:edge}:{width:edge,height:edge};
}
function v43FrameRect(sw,sh,dw,dh,fit){
 if(![sw,sh,dw,dh].every(n=>Number.isFinite(n)&&n>0))throw Error('Dimensões inválidas.');
 const scale=(fit==='cover'?Math.max:Math.min)(dw/sw,dh/sh),w=sw*scale,h=sh*scale;
 return {x:(dw-w)/2,y:(dh-h)/2,w,h};
}

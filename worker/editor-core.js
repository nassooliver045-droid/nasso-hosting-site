// Shared, pure editor validation and WebM duration metadata repair.
const EDIT_FILTERS={normal:'none',warm:'sepia(0.28) saturate(1.25)',cool:'saturate(0.85) hue-rotate(12deg)',mono:'grayscale(1)',vivid:'saturate(1.4) contrast(1.08)'};
function editPlan(duration,start,end,cover,filter,text){
 const d=Number(duration),a=Number(start),b=Number(end),c=Number(cover);
 if(!Number.isFinite(d)||d<=0||![a,b,c].every(Number.isFinite)||a<0||b>d+.01||b-a<.25||b-a>180.01||c<a||c>b)throw Error('Ajuste o recorte e a capa para um trecho de até 3 minutos.');
 const effect=Object.hasOwn(EDIT_FILTERS,filter)?filter:'normal',caption=String(text||'').trim().slice(0,80);
 return {start:a,end:Math.min(b,d),cover:Math.max(0,Math.min(c-a,b-a-.05)),filter:effect,text:caption,render:a>.01||b<d-.01||effect!=='normal'||!!caption};
}
// Aim below the upload cap with headroom for variable bitrate and container overhead.
function exportBitrate(seconds,compress=false,quality='auto'){
 const duration=Math.max(.25,Number(seconds)||180),budget=Math.floor(28*1024*1024*8/duration)-96000;
 const cap=quality==='360'?450000:quality==='540'?800000:quality==='720'?1300000:compress?850000:1300000;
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

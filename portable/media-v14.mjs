// Bounded packet-level inspection of untrusted uploads, before any storage write.
// This is NOT full decoding, antivirus, transcode, or content moderation.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const run=promisify(execFile);
const LIMIT=40*1024*1024, MAX_OUTPUT=5*1024*1024;
const formats={'video/mp4':'mov','video/quicktime':'mov','video/webm':'matroska'};
const codecs=new Set(['h264','hevc','av1','vp8','vp9','mpeg4']);
const invalid=()=>({ok:false,status:400,reason:'invalid',error:'Vídeo inválido ou incompatível. Exporte novamente em MP4 (H.264) ou WebM.'});
const unavailable=()=>({ok:false,status:503,reason:'unavailable',error:'Validação de vídeo temporariamente indisponível. Tente novamente em instantes.'});
const long=()=>({ok:false,status:400,reason:'duration',error:'O vídeo curto deve ter no máximo 3 minutos.'});
const numeric=v=>typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))?Number(v):NaN;
export function inspectProbe(output,maxSeconds=180){
 const streams=new Map(),packets=new Map();let declared=NaN,total=0;
 for(const line of output.split('\n')){
  if(!line)continue;
  const [kind,...fields]=line.trimEnd().split('|'),f=Object.create(null);
  for(const field of fields){const i=field.indexOf('=');if(i>0&&!field.startsWith('tag:'))f[field.slice(0,i)]=field.slice(i+1);}
  if(kind==='stream'){
   const id=numeric(f.index);if(!Number.isSafeInteger(id)||id<0||streams.has(id))return invalid();
   streams.set(id,f);if(streams.size>8)return invalid();
  }else if(kind==='format'){declared=numeric(f.duration);}
  else if(kind==='packet'){
   if(++total>60000)return invalid();
   const id=numeric(f.stream_index),pts=numeric(f.pts_time),dts=numeric(f.dts_time),t=Number.isFinite(pts)?pts:dts,d=numeric(f.duration_time),size=numeric(f.size);
   if(!Number.isSafeInteger(id)||id<0||id>1000||!Number.isSafeInteger(size)||size<=0||!Number.isFinite(t))return invalid();
   if(Math.abs(t)>3600||Number.isFinite(d)&& (d<0||d>maxSeconds+.25))return invalid();
   const p=packets.get(id)||{count:0,start:Infinity,end:-Infinity};p.count++;p.start=Math.min(p.start,t);p.end=Math.max(p.end,t+(Number.isFinite(d)?d:0));packets.set(id,p);
   if(p.end-p.start>maxSeconds+.25)return long();
  }
 }
 if(!Number.isFinite(declared)||declared<=0)return invalid();
 if(declared>maxSeconds+.01)return long();
 if([...packets.keys()].some(id=>!streams.has(id)))return invalid();
 const video=[...streams.entries()].filter(([,s])=>s.codec_type==='video'&&s['disposition:attached_pic']!=='1');
 if(video.length!==1)return invalid();
 const [id,s]=video[0],p=packets.get(id),width=numeric(s.width),height=numeric(s.height);
 if(!codecs.has(s.codec_name)||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<16||height<16||width>4096||height>4096||width*height>4096*2160||!p?.count)return invalid();
 const media=[...streams].filter(([,s])=>s.codec_type==='video'&&s['disposition:attached_pic']!=='1'||s.codec_type==='audio').map(([id])=>packets.get(id)).filter(Boolean);
 const span=Math.max(...media.map(p=>p.end))-Math.min(...media.map(p=>p.start));
 if(span>maxSeconds+.25)return long();
 return {ok:true,duration:Math.min(maxSeconds,Math.max(declared,span))};
}
export async function checkProbe(binary='ffprobe'){
 await run(binary,['-version'],{timeout:5000,maxBuffer:65536,env:{PATH:process.env.PATH||'/usr/bin:/bin',LANG:'C'}});
}
export function createMediaValidator({binary='ffprobe',timeout=25000,clock=Date.now}={}){
 let active=0,accepted=0,invalidCount=0,busy=0,unavailableCount=0,totalMs=0;
 return {
  async validate(bytes,mime,maxSeconds){
   if(!Object.hasOwn(formats,mime)||!bytes?.byteLength||bytes.byteLength>LIMIT){invalidCount++;return invalid();}
   if(active){busy++;return {ok:false,status:429,reason:'busy',error:'Outro vídeo está sendo validado. Tente novamente em instantes.'};}
   active++;const start=clock();let dir,result;
   try{
    dir=await mkdtemp(join(tmpdir(),'vertice-probe-'));const file=join(dir,'input');
    await writeFile(file,Buffer.from(bytes),{mode:0o600});
    const args=['-v','error','-max_alloc','33554432','-threads','1','-protocol_whitelist','file','-f',formats[mime],...(formats[mime]==='mov'?['-enable_drefs','0']:[]),'-show_packets','-show_streams','-show_format','-show_entries','packet=stream_index,pts_time,dts_time,duration_time,size:stream=index,codec_type,codec_name,width,height:stream_disposition=attached_pic:format=duration:stream_tags=:format_tags=','-of','compact=p=1:nk=0',file];
    try{const {stdout,stderr}=await run(binary,args,{timeout,maxBuffer:MAX_OUTPUT,killSignal:'SIGKILL',env:{PATH:process.env.PATH||'/usr/bin:/bin',LANG:'C'},cwd:dir});result=stderr.trim()?invalid():inspectProbe(stdout,maxSeconds);}
    catch(e){result=e.code==='ENOENT'||e.code==='EACCES'||e.killed||e.signal?unavailable():invalid();}
   }catch{result=unavailable();}
   finally{if(dir)try{await rm(dir,{recursive:true,force:true});}catch{console.error('Media probe temporary cleanup failed');}active--;totalMs+=Math.max(0,clock()-start);}
   if(result.ok)accepted++;else if(result.reason==='unavailable')unavailableCount++;else invalidCount++;
   return result;
  },
  snapshot(){const completed=accepted+invalidCount+unavailableCount;return {active,accepted,invalid:invalidCount,busy,unavailable:unavailableCount,averageMs:completed?Math.round(totalMs/completed):null};}
 };
}

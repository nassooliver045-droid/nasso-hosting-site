import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const run=promisify(execFile);
export const SAMPLE_MAX=524288,SAMPLE_LIMIT=24,CREATOR_SAMPLE_LIMIT=2;
export const validUUID=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
const validMime={'video/mp4':'mov','video/quicktime':'mov','video/webm':'matroska'};
const visible="v.moderation_status='published' AND v.format='short' AND p.status='active'";
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const fail=(status,error)=>json({error},status);
export async function checkSampleEncoder(){const r=await run("ffmpeg",["-hide_banner","-encoders"],{timeout:5000,maxBuffer:262144});if(!/\blibx264\b/.test(r.stdout))throw Error("Encoder unavailable");}
export async function makePublicSample(bucket,video){
 const size=Number(video.bytes),format=validMime[video.mime];if(!format||!Number.isSafeInteger(size)||size<1||size>40*1024*1024)throw Error('Unsupported source');
 const temp=await mkdtemp(join(tmpdir(),'vertice-sample-'));try{
  const input=join(temp,'input'),out=join(temp,'sample.mp4');
  const obj=await bucket.get('videos/'+video.id,{range:{offset:0,length:size},expectedSize:size});
  if(!obj?.body)throw Error('Source missing');
  await pipeline(Readable.fromWeb(obj.body),createWriteStream(input,{mode:0o600}),{signal:AbortSignal.timeout(40000)});
  if((await stat(input)).size!==size)throw Error('Source incomplete');
  const args=['-nostdin','-v','error','-max_alloc','33554432','-threads','1','-filter_threads','1','-protocol_whitelist','file','-f',format,...(format==='mov'?['-enable_drefs','0']:[]),'-i',input,'-t','8','-map','0:V:0','-an','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-vf','scale=360:640:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=15','-c:v','libx264','-threads','1','-preset','veryfast','-crf','30','-maxrate','300k','-bufsize','300k','-pix_fmt','yuv420p','-movflags','+faststart','-y',out];
  await run('ffmpeg',args,{timeout:35000,killSignal:'SIGKILL',maxBuffer:65536,cwd:temp,env:{PATH:process.env.PATH||'/usr/bin:/bin',LANG:'C'}});
  const bytes=await stat(out);if(bytes.size<100||bytes.size>SAMPLE_MAX)throw Error('Sample too large');return await readFile(out);
 }finally{await rm(temp,{recursive:true,force:true});}
}
export function sampleRange(range,size){
 if(!Number.isSafeInteger(size)||size<1||size>SAMPLE_MAX)return null;if(!range)return {start:0,end:size-1,partial:false};
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return null;const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;if(a!==null&&!Number.isSafeInteger(a)||b!==null&&!Number.isSafeInteger(b)||a===null&&b===0)return null;
 const start=a===null?Math.max(0,size-b):a,end=a===null||b===null?size-1:Math.min(size-1,b);return start>=size||start>end?null:{start,end,partial:true};
}
export function createPublicSamples(pool,bucket,{encode=makePublicSample,clock=Date.now}={}){
 let busy=false,lastGeneration=0;const creatorCooldown=new Map();
 const info=async id=>validUUID(id)?(await pool.query('SELECT v.id,v.title,p.handle,p.display_name FROM public_video_samples s JOIN videos v ON v.id=s.video_id JOIN profiles p ON p.user_id=v.owner WHERE v.id=$1 AND '+visible,[id])).rows[0]||null:null;
 async function media(req,id){
  if(!validUUID(id))return fail(404,'Amostra indisponível.');
  const row=(await pool.query('SELECT s.clip FROM public_video_samples s JOIN videos v ON v.id=s.video_id JOIN profiles p ON p.user_id=v.owner WHERE v.id=$1 AND '+visible,[id])).rows[0];if(!row)return fail(404,'Amostra indisponível.');
  const bytes=row.clip,r=sampleRange(req.headers.get('range'),bytes.length);if(!r)return new Response(null,{status:416,headers:{'content-range':'bytes */'+bytes.length,'cache-control':'no-store','accept-ranges':'bytes'}});
  const h={'content-type':'video/mp4','cache-control':'no-store','accept-ranges':'bytes','content-length':String(r.end-r.start+1),'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','cross-origin-resource-policy':'same-origin'};
  if(r.partial)h['content-range']='bytes '+r.start+'-'+r.end+'/'+bytes.length;
  return new Response(req.method==='HEAD'?null:bytes.subarray(r.start,r.end+1),{status:r.partial?206:200,headers:h});
 }
 async function own(account,req,id){
  if(!account)return fail(401,'Entre na sua conta.');
  if(req.method==='GET'&&!id){const r=await pool.query('SELECT s.video_id,s.created_at FROM public_video_samples s JOIN videos v ON v.id=s.video_id WHERE v.owner=$1 ORDER BY s.created_at DESC',[account.id]);return json({items:r.rows,limit:CREATOR_SAMPLE_LIMIT});}
  if(!validUUID(id)||!['PUT','DELETE'].includes(req.method))return fail(405,'Operação indisponível.');
  if(busy)return fail(429,'Outra amostra está sendo preparada; aguarde.');
  if(req.method==='DELETE'){await pool.query('DELETE FROM public_video_samples s USING videos v WHERE s.video_id=v.id AND v.id=$1 AND v.owner=$2',[id,account.id]);return json({ok:true});}
  let data;try{data=await req.json()}catch{return fail(400,'Confirme a publicação pública.');}if(data?.consent!==true)return fail(400,'Confirme que você autoriza os primeiros 8 segundos sem áudio, título e nome público.');
  const source=(await pool.query('SELECT v.id,v.bytes,v.mime FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.id=$1 AND v.owner=$2 AND '+visible,[id,account.id])).rows[0];if(!source)return fail(404,'Vídeo indisponível.');
  if(await info(id))return json({ok:true,already:true});
  if(busy||clock()-lastGeneration<10000||creatorCooldown.has(account.id)&&clock()-creatorCooldown.get(account.id)<60000)return fail(429,'Aguarde antes de gerar outra amostra.');
  busy=true;lastGeneration=clock();creatorCooldown.set(account.id,lastGeneration);if(creatorCooldown.size>2048)creatorCooldown.delete(creatorCooldown.keys().next().value);
  try{
   const counts=(await pool.query('SELECT COUNT(*) AS total,COUNT(*) FILTER(WHERE v.owner=$1) AS own FROM public_video_samples s JOIN videos v ON v.id=s.video_id',[account.id])).rows[0];if(Number(counts.total)>=SAMPLE_LIMIT||Number(counts.own)>=CREATOR_SAMPLE_LIMIT)return fail(409,'Limite de amostras da beta atingido. Retire uma amostra antes de criar outra.');
   const clip=await encode(bucket,source);if(!Buffer.isBuffer(clip)||clip.length<1||clip.length>SAMPLE_MAX)return fail(400,'Amostra incompatível.');
   const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(74162031)');
    await c.query('SELECT v.id FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.id=$1 AND v.owner=$2 FOR SHARE OF v,p',[id,account.id]);
    const result=await c.query('INSERT INTO public_video_samples(video_id,clip,created_at) SELECT v.id,$3,$4 FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.id=$1 AND v.owner=$2 AND '+visible+' AND (SELECT COUNT(*) FROM public_video_samples)<$5 AND (SELECT COUNT(*) FROM public_video_samples s JOIN videos ov ON ov.id=s.video_id WHERE ov.owner=$2)<$6 ON CONFLICT(video_id) DO NOTHING',[id,account.id,clip,clock(),SAMPLE_LIMIT,CREATOR_SAMPLE_LIMIT]);
    await c.query('COMMIT');return result.rowCount?json({ok:true},201):fail(409,'Vídeo alterado ou limite atingido. Atualize o estúdio.');
   }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release()}
  }catch(e){console.error('Public sample generation failed',e.name);return fail(503,'Não foi possível preparar a amostra agora. Seu vídeo original não foi alterado.');}finally{busy=false;}
 }
 return {info,media,own};
}

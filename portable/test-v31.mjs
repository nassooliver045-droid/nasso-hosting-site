import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {makePublicSample,createPublicSamples,sampleRange,SAMPLE_MAX} from './public-samples-v31.mjs';
import {sharedLanding} from './deep-links-v20.mjs';
const dir=await mkdtemp(join(tmpdir(),'v31-test-')),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
try{
 const source=join(dir,'source.mp4'),out=join(dir,'sample.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x480:rate=12','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','10','-c:v','libx264','-threads','1','-c:a','aac','-y',source]);
 const original=await readFile(source),bucket={async get(key,opts){assert.equal(key,'videos/'+id);assert.equal(opts.expectedSize,original.length);return {body:new Response(original).body}}};
 const clip=await makePublicSample(bucket,{id,bytes:original.length,mime:'video/mp4'});assert(clip.length<=SAMPLE_MAX);await writeFile(out,clip);
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',out]).toString());assert(Number(meta.format.duration)<=8.1);assert.equal(meta.streams.filter(s=>s.codec_type==='audio').length,0);assert.equal(meta.streams.filter(s=>s.codec_type==='video').length,1);
 assert.deepEqual(sampleRange('bytes=0-9',clip.length),{start:0,end:9,partial:true});assert.equal(sampleRange('bytes=0-4,7-9',clip.length),null);
 let opted=false;const queries=[];const pool={async query(sql,args){queries.push(sql);return {rows:opted?[sql.includes('s.clip')?{clip}:{id,title:'<script>x</script>',handle:'author'}]:[]}}};
 const s=createPublicSamples(pool,bucket);const req=new Request('https://test.invalid/amostra/'+id+'/media',{headers:{range:'bytes=0-9'}});
 assert.equal(await s.info(id),null);assert.equal((await s.media(req,id)).status,404);assert.equal((await s.own(null,new Request('https://test.invalid/api/v31/samples'),null)).status,401);opted=true;const answer=await s.media(req,id);assert.equal(answer.status,206);assert.equal((await answer.arrayBuffer()).byteLength,10);assert.equal(answer.headers.get('cache-control'),'no-store');assert(queries.every(q=>q.includes("v.moderation_status='published'")&&q.includes("p.status='active'")));
 const page=await sharedLanding('/?v='+id,true,await s.info(id)).text();assert(page.includes('/amostra/'+id+'/media'));assert(!page.includes('<script>x</script>'));assert(!(await sharedLanding('/?v='+id,true).text()).includes('<video'));
 console.log('PASS V31: real ffmpeg separate silent 8-second clip, bounded size/range, opted-in visibility checks and escaped public markup.');
}finally{await rm(dir,{recursive:true,force:true})}

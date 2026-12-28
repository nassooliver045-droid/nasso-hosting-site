import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createMediaValidator,inspectProbe,checkProbe} from './media-v14.mjs';
await checkProbe();
const dir=await mkdtemp(join(tmpdir(),'vertice-v14-test-'));
const validate=createMediaValidator();
try{
 for(const [ext,mime,codec] of [['mp4','video/mp4','libx264'],['webm','video/webm','libvpx-vp9'],['mov','video/quicktime','libx264']]){
  const file=join(dir,'test.'+ext);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:size=128x128:rate=15','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','1','-c:v',codec,'-c:a',ext==='webm'?'libopus':'aac','-y',file]);
  const bytes=await readFile(file);const result=await validate.validate(bytes,mime,180);
  assert(result.ok,JSON.stringify({ext,result}));
  assert(result.duration>0.8&&result.duration<1.5);
  assert.equal((await validate.validate(bytes,mime,0.3)).ok,false);
  assert.equal((await validate.validate(bytes.subarray(0,64),mime,180)).ok,false);
  if(ext==='mp4'){const pending=validate.validate(bytes,mime,180);assert.equal((await validate.validate(bytes,mime,180)).status,429);assert((await pending).ok);}
 }
 assert.equal((await validate.validate(Buffer.from('not media'),'video/mp4',180)).ok,false);
 assert.equal((await validate.validate(Buffer.from('not media'),'text/html',180)).ok,false);
 const audio=join(dir,'audio.mp4');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','1','-c:a','aac','-y',audio]);assert.equal((await validate.validate(await readFile(audio),'video/mp4',180)).ok,false);
 const unavailable=createMediaValidator({binary:'/not-a-real-binary-vertice'});assert.equal((await unavailable.validate(Buffer.from('abc'),'video/mp4',180)).status,503);
 const falseDuration='packet|stream_index=0|pts_time=0.0|duration_time=0.04|size=10\npacket|stream_index=0|pts_time=200.0|duration_time=0.04|size=10\nstream|index=0|codec_name=h264|codec_type=video|width=100|height=100|disposition:attached_pic=0\nformat|duration=1.0';
 assert.equal(inspectProbe(falseDuration).reason,'duration');
 assert.equal(inspectProbe('stream|index=0|codec_name=h264|codec_type=video|width=100|height=100\nformat|duration=1.0').ok,false);
 assert.equal(validate.snapshot().active,0);assert.equal(validate.snapshot().accepted,4);assert.equal(validate.snapshot().busy,1);
 const server=await readFile('portable/server.mjs','utf8'),index=await readFile('worker/index.js','utf8'),admin=await readFile('worker/admin.js','utf8'),html=await readFile('worker/admin.html','utf8');
 assert(index.indexOf('await env.V14_MEDIA_VALIDATE(bytes')<index.indexOf("await env.BUCKET.put('videos/'+id,bytes"));
 assert(server.indexOf('if(administrative&&account.email')<server.indexOf('await readLimitedBody(req.iterator'));
 assert.match(admin,/V14_PRIORITY_SQL/);assert.match(admin,/CASE WHEN r.status='open' THEN r.created_at END ASC/);assert.match(server,/WHERE NOT EXISTS\(SELECT 1 FROM videos v/);
 new Function(html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]);
 console.log('PASS V14: MP4, WebM, MOV with audio, invalid/truncated/audio-only, fabricated short metadata, concurrent gate, missing probe, pre-upload ordering, admin prechecks, report queue, monitoring and UI syntax.');
}finally{await rm(dir,{recursive:true,force:true});}

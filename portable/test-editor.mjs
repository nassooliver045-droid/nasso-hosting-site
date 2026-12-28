import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const {editPlan,coverAt,repairWebmDuration,exportBitrate}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker/editor-core.js','utf8')+'\nexport {editPlan,coverAt,repairWebmDuration,exportBitrate};').toString('base64'));
assert.deepEqual(editPlan(10,2,8,4,'warm','Teste'),{start:2,end:8,cover:2,filter:'warm',text:'Teste',render:true});
assert.equal(editPlan(10,0,10,2,'normal','').render,false);
assert.throws(()=>editPlan(200,0,200,5,'normal',''));
assert.throws(()=>editPlan(10,5,4,4,'normal',''));
assert.equal(coverAt('100',5),4.95);assert.equal(coverAt(null,5),.1);assert.equal(coverAt('-4',5),.1);
assert.equal(exportBitrate(10,true),850000);assert.equal(exportBitrate(10,false),1300000);assert.ok(exportBitrate(180,false)<1300000);assert.ok((exportBitrate(180,true)+96000)*180/8<40*1024*1024);
const work=fs.mkdtempSync(path.join(os.tmpdir(),'vertice-editor-'));try{
 const raw=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=160x240:r=24','-t','2','-c:v','libvpx','-f','webm','pipe:1']);
 const fixed=repairWebmDuration(raw,2);const file=path.join(work,'edited.webm');fs.writeFileSync(file,fixed);
 const probed=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',file]));
 assert.equal(Number(probed.format.duration),2);assert.equal(probed.streams[0].codec_name,'vp8');
 execFileSync('ffmpeg',['-v','error','-i',file,'-f','null','-']);
 console.log('PASS: trim/cover validation, streaming WebM duration repair, ffprobe and full decode.');
}finally{fs.rmSync(work,{recursive:true,force:true});}

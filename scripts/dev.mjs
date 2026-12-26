// Development-only preview. This server is excluded from the Worker artifact.
// Local SQLite + memory bucket, synthetic videos, local fixed test identity.
import http from 'node:http';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){const st=db.prepare(sql);let params=[];return {bind(...args){params=args;return this},async run(){return st.run(...params)},async first(){return st.get(...params)},async all(){return {results:st.all(...params)}}}},async batch(st){for(const q of st)await q.run()}};
const files=new Map();
const BUCKET={async put(k,buf,o){files.set(k,{buf,type:o.httpMetadata.contentType})},async head(k){const x=files.get(k);return x?{size:x.buf.byteLength,writeHttpMetadata(h){h.set('content-type',x.type)}}:null},async get(k,{range}){const x=files.get(k);return x?{body:x.buf.slice(range.offset,range.offset+range.length)}:null},async delete(k){files.delete(k)}};
const env={DB,BUCKET,VERTICE_ADMIN_EMAIL:'admin@example.test'};
const creator='qa-creator',viewer='qa-viewer';
db.prepare('INSERT INTO profiles(user_id,handle,display_name,bio,interests,personalized,created_at) VALUES(?,?,?,?,?,?,?)').run(creator,'estudio_vertice','Estúdio Vértice','Perfil de teste local','[]',0,Date.now());
db.prepare('INSERT INTO profiles(user_id,handle,display_name,bio,interests,personalized,created_at) VALUES(?,?,?,?,?,?,?)').run(viewer,'visitante_preview','Visitante Preview','','["Ciência"]',1,Date.now());
db.prepare("UPDATE profiles SET dm_policy='everyone' WHERE user_id=?").run(creator);
db.prepare('INSERT INTO direct_messages(id,sender_id,recipient_id,body,created_at) VALUES(?,?,?,?,?)').run('qa-message',creator,viewer,'Olá! Esta mensagem existe apenas no ambiente de teste local.',Date.now());
db.prepare('INSERT INTO notifications(id,user_id,actor_id,kind,target_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?)').run('qa-notice',viewer,creator,'message','qa-message','qa-message',Date.now());
for(const [i,title,category,color] of [[0,'Teste local: movimento e profundidade','Ciência','0x273b62'],[1,'Teste local: cores em movimento','Entretenimento','0x506e30'],[2,'Teste local: vídeo vertical','Tecnologia','0x674277']]){
  const id='00000000-0000-4000-8000-00000000000'+i;
  const bytes=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c='+color+':s=270x480:r=15','-vf',"drawbox=x='30+20*sin(t*2)':y=80:w=210:h=150:color=white@0.2:t=fill,drawbox=x=30:y=270:w=150:h=80:color=white@0.3:t=fill",'-t','5','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  files.set('videos/'+id,{buf:bytes,type:'video/mp4'});
  db.prepare('INSERT INTO videos(id,owner,author,title,description,category,format,mime,bytes,created_at,views) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,creator,'Estúdio Vértice',title,'Vídeo sintético usado apenas para verificação local da interface.',category,'short','video/mp4',bytes.byteLength,Date.now()-i*1000,0);
}
http.createServer(async(req,res)=>{try{const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id',viewer);headers.set('oai-authenticated-user-full-name','Visitante Preview');headers.set('oai-authenticated-user-email','admin@example.test');const init={method:req.method,headers};if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
const reply=await worker.fetch(new Request('http://'+req.headers.host+req.url,init),env);res.writeHead(reply.status,Object.fromEntries(reply.headers));if(reply.body)Readable.fromWeb(reply.body).pipe(res);else res.end();}catch(e){console.error(e);res.writeHead(500);res.end('Preview error');}}).listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Vértice preview ready'));

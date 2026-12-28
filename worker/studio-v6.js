// Social collections are read through the same video visibility rules as the main feed.
const uuidV6=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
function scheduleV6(value,now=Date.now()){
 if(value==null||value==='')return null;
 const at=Number(value);if(!Number.isSafeInteger(at)||at<now+60000||at>now+30*86400000)throw Error('Agende entre 1 minuto e 30 dias no futuro.');
 return at;
}
function cleanVtt(value){
 if(typeof value!=='string'||value.length>32000)throw Error('Arquivo VTT de até 32 mil caracteres.');
 const lines=value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split('\n');
 if(lines.shift()?.trim()!=='WEBVTT')throw Error('Use um arquivo WebVTT com cabeçalho WEBVTT.');
 const groups=lines.join('\n').trim().split(/\n\s*\n/);if(groups.length>200)throw Error('Máximo de 200 legendas.');
 const out=['WEBVTT'];
 const seconds=t=>{const p=t.split(':').map(Number);return p.length===3?p[0]*3600+p[1]*60+p[2]:p[0]*60+p[1];};
 let last=-1;
 for(const group of groups){const [time,...body]=group.split('\n');const m=time.match(/^((?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}) --> ((?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3})$/);
 if(!m||!body.length||seconds(m[1])<last||seconds(m[2])<=seconds(m[1])||seconds(m[2])>180||body.join('\n').length>500||/[<>]/.test(body.join('')))throw Error('Use legendas em texto simples, com tempos crescentes e até 3 minutos.');last=seconds(m[1]);out.push(time+'\n'+body.join('\n'));}
 return out.join('\n\n')+'\n';
}
async function v6Api(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const method=req.method,p=u.pathname,me=await profileOf(env,user.id);
 if(!me)return j({error:'Crie seu perfil.'},403);
 if(method!=='GET'&&me.status!=='active')return j({error:'Conta indisponível.'},403);
 if(method!=='GET'&&!await rateAllow(env,user.id,'v6_write',30,60))return rateDenied();
 const schedule=p.match(/^\/api\/v6\/schedule\/([a-f0-9-]{36})$/);
 if(schedule&&method==='PUT'){
  const data=await req.json();let at=null;if(data.publish_now!==true){try{at=scheduleV6(data.at);if(at===null)throw Error('Escolha um horário.');}catch(e){return j({error:e.message},400);}}
  const result=await env.DB.prepare("UPDATE videos SET scheduled_at=?,moderation_status=?,created_at=CASE WHEN ?='published' THEN ? ELSE created_at END WHERE id=? AND owner=? AND moderation_status='scheduled'").bind(at,at===null?'published':'scheduled',at===null?'published':'scheduled',Date.now(),schedule[1],user.id).run();
  return Number(result.meta?.changes??result.changes??0)>0?j({ok:true,scheduled_at:at}):j({error:'Vídeo agendado não encontrado.'},404);
 }
 const target=p.match(/^\/api\/v6\/(repost|captions)\/([a-f0-9-]{36})$/);
 if(target){const [,type,id]=target,v=await getReviewVideo(env,id);
 if(type==='captions'&&method==='PUT'){
  if(!v||v.owner!==user.id)return j({error:'Vídeo não encontrado.'},404);
  const data=await req.json();if(data.vtt===''){await env.DB.prepare('DELETE FROM video_captions WHERE video_id=?').bind(id).run();return j({ok:true});}
  let vtt;try{vtt=cleanVtt(data.vtt)}catch(e){return j({error:e.message},400)}
  await env.DB.prepare('INSERT INTO video_captions(video_id,vtt,updated_at) VALUES(?,?,?) ON CONFLICT(video_id) DO UPDATE SET vtt=excluded.vtt,updated_at=excluded.updated_at').bind(id,vtt,Date.now()).run();return j({ok:true});
 }
 if(!activeVideo(v)||v.format!=='short'||await isBlocked(env,user.id,v.owner))return j({error:'Vídeo não encontrado.'},404);
 if(type==='captions'&&method==='GET'){const row=await env.DB.prepare('SELECT vtt FROM video_captions WHERE video_id=?').bind(id).first();return row?new Response(row.vtt,{headers:{'content-type':'text/vtt; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}}):new Response('WEBVTT\n\n',{headers:{'content-type':'text/vtt; charset=utf-8','cache-control':'no-store'}});}
 if(type==='repost'&&method==='PUT'){
  const {reposted}=await req.json();if(typeof reposted!=='boolean'||v.owner===user.id)return j({error:'Ação inválida.'},400);
  if(reposted){const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM video_reposts WHERE user_id=?').bind(user.id).first();if(count.n>=200)return j({error:'Limite de 200 republicações.'},409);
   await env.DB.prepare('INSERT INTO video_reposts(user_id,video_id,created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(user.id,id,Date.now()).run();}
  else await env.DB.prepare('DELETE FROM video_reposts WHERE user_id=? AND video_id=?').bind(user.id,id).run();
  return j({reposted});
 }
 }
 if(p==='/api/v6/playlists'&&method==='POST'){
  const data=await req.json(),title=safe(data.title).slice(0,60);if(!title)return j({error:'Informe o nome da coleção.'},400);
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM creator_playlists WHERE owner=?').bind(user.id).first();if(count.n>=12)return j({error:'Limite de 12 playlists.'},409);
  const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO creator_playlists(id,owner,title,created_at) VALUES(?,?,?,?)').bind(id,user.id,title,Date.now()).run();return j({id,title},201);
 }
 const pl=p.match(/^\/api\/v6\/playlists\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 if(pl){const [,id,videoId]=pl,record=await env.DB.prepare('SELECT * FROM creator_playlists WHERE id=? AND owner=?').bind(id,user.id).first();if(!record)return j({error:'Playlist não encontrada.'},404);
  if(!videoId&&method==='DELETE'){await env.DB.prepare('DELETE FROM creator_playlists WHERE id=? AND owner=?').bind(id,user.id).run();return j({ok:true});}
  if(videoId&&method==='DELETE'){await env.DB.prepare('DELETE FROM playlist_items WHERE playlist_id=? AND video_id=?').bind(id,videoId).run();return j({ok:true});}
  if(videoId&&method==='PUT'){const v=await getReviewVideo(env,videoId);if(!activeVideo(v)||v.owner!==user.id||v.format!=='short')return j({error:'Escolha um vídeo publicado seu.'},404);
   const n=await env.DB.prepare('SELECT COUNT(*) AS n FROM playlist_items WHERE playlist_id=?').bind(id).first();if(n.n>=60)return j({error:'Limite de 60 vídeos por playlist.'},409);
   await env.DB.prepare('INSERT INTO playlist_items(playlist_id,video_id,created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(id,videoId,Date.now()).run();return j({ok:true});}
 }
 const creator=p.match(/^\/api\/v6\/collections\/([a-z0-9_.]{3,24})$/);
 if(creator&&method==='GET'){
  const peer=await env.DB.prepare('SELECT user_id,status FROM profiles WHERE handle=? COLLATE NOCASE').bind(creator[1]).first();if(!peer||peer.status!=='active'||await isBlocked(env,user.id,peer.user_id))return j({error:'Perfil indisponível.'},404);
  const [pls,items,reposts]=await Promise.all([
   env.DB.prepare('SELECT id,title FROM creator_playlists WHERE owner=? ORDER BY created_at DESC LIMIT 12').bind(peer.user_id).all(),
   env.DB.prepare('SELECT i.playlist_id,i.video_id FROM playlist_items i JOIN creator_playlists p ON p.id=i.playlist_id WHERE p.owner=? ORDER BY i.created_at DESC LIMIT 720').bind(peer.user_id).all(),
   env.DB.prepare('SELECT video_id FROM video_reposts WHERE user_id=? ORDER BY created_at DESC LIMIT 200').bind(peer.user_id).all()]);
  const ids=[...new Set([...items.results,...reposts.results].map(x=>x.video_id))];const visible=new Map((ids.length?await getVideos(env,user,null,false,null,600,null,ids):[]).map(v=>[v.id,v]));
  return j({playlists:pls.results.map(x=>({...x,videos:items.results.filter(i=>i.playlist_id===x.id&&visible.has(i.video_id)).map(i=>visible.get(i.video_id))})),reposts:reposts.results.filter(x=>visible.has(x.video_id)).map(x=>visible.get(x.video_id))});
 }
 if(p==='/api/v6/following-reposts'&&method==='GET'){
  const records=await env.DB.prepare("SELECT r.video_id,MAX(r.created_at) AS latest FROM video_reposts r JOIN follows f ON f.creator_id=r.user_id JOIN profiles p ON p.user_id=r.user_id WHERE f.user_id=? AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=?)) GROUP BY r.video_id ORDER BY latest DESC LIMIT 60").bind(user.id,user.id,user.id).all();
  const ids=records.results.map(x=>x.video_id);return j({videos:ids.length?await getVideos(env,user,null,false,null,60,null,ids):[]});
 }
 return j({error:'Rota não encontrada.'},404);
}

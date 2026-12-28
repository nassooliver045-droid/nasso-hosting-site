const v8CoverMax=36000;
const v8CoverW=270,v8CoverH=480;
const v8ImageResponse=encoded=>new Response(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'"}});
function v8Draft(data){
 const title=typeof data.title==='string'?data.title.trim():'',description=typeof data.description==='string'?data.description.trim():'',category=data.category;
 if(title.length>120||description.length>1500||!cats.includes(category)||(!title&&!description))throw Error('Escreva um título ou descrição e escolha a categoria.');
 return {title,description,category};
}
async function v8Api(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const p=u.pathname,m=req.method,cover=p.match(/^\/api\/v8\/cover\/([a-f0-9-]{36})$/);
 if(cover&&m==='GET'){
  const row=await env.DB.prepare("SELECT c.jpeg_base64 FROM video_covers c JOIN videos v ON v.id=c.video_id JOIN profiles p ON p.user_id=v.owner WHERE c.video_id=? AND v.moderation_status='published' AND v.format='short' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?))").bind(cover[1],user.id,user.id).first();
  return row?v8ImageResponse(row.jpeg_base64):new Response(null,{status:404,headers:{'cache-control':'private, no-store'}});
 }
 const me=await profileOf(env,user.id);if(!me)return j({error:'Crie seu perfil.'},403);
 if(m!=='GET'&&me.status!=='active')return j({error:'Conta indisponível.'},403);
 if(m!=='GET'&&!await rateAllow(env,user.id,'v8_write',24,60))return rateDenied();
 if(cover&&['PUT','DELETE'].includes(m)){
  const id=cover[1],v=await getReviewVideo(env,id);if(!v||v.owner!==user.id||v.format!=='short')return j({error:'Vídeo não encontrado.'},404);
  if(m==='DELETE'){await env.DB.prepare('DELETE FROM video_covers WHERE video_id=?').bind(id).run();return j({cover_version:null});}
  let clean;try{const body=await req.json();clean=cleanAvatarV7(body.jpeg,v8CoverW,v8CoverH,v8CoverMax)}catch(e){return j({error:e.message},400);}
  // A global cap limits the amount of auxiliary images in the free database.
  const old=await env.DB.prepare('SELECT 1 FROM video_covers WHERE video_id=?').bind(id).first();
  if(!old){
   const [all,own]=await Promise.all([env.DB.prepare('SELECT COUNT(*) AS n FROM video_covers').first(),env.DB.prepare('SELECT COUNT(*) AS n FROM video_covers c JOIN videos v ON v.id=c.video_id WHERE v.owner=?').bind(user.id).first()]);
   if(all.n>=800||own.n>=100)return j({error:'Limite de capas da beta atingido. O vídeo continua disponível.'},409);
  }
  const now=Date.now();
  if(old){
   const r=await env.DB.prepare('UPDATE video_covers SET jpeg_base64=?,updated_at=? WHERE video_id=?').bind(clean,now,id).run();if(!Number(r.meta?.changes??r.changes??0))return j({error:'Capa removida. Tente novamente.'},409);
  }else{
   // The unique slot constraint enforces the global cap even with simultaneous requests.
   try{const r=await env.DB.prepare('INSERT INTO video_covers(video_id,jpeg_base64,updated_at,cover_slot) SELECT ?,?,?,candidate.slot FROM generate_series(1,800) AS candidate(slot) WHERE NOT EXISTS(SELECT 1 FROM video_covers c WHERE c.cover_slot=candidate.slot) ORDER BY candidate.slot LIMIT 1').bind(id,clean,now).run();if(!Number(r.meta?.changes??r.changes??0))return j({error:'Limite de capas atingido.'},409);}catch(e){if(e.code==='23505')return j({error:'Capas concorrentes. Tente novamente.'},409);throw e;}
  }
  return j({cover_version:now});
 }
 if(p==='/api/v8/draft'){
  if(m==='GET'){const draft=await env.DB.prepare('SELECT title,description,category,updated_at FROM upload_drafts WHERE owner=?').bind(user.id).first();return j({draft});}
  if(m==='DELETE'){await env.DB.prepare('DELETE FROM upload_drafts WHERE owner=?').bind(user.id).run();return j({ok:true});}
  if(m==='PUT'){let d;try{d=v8Draft(await req.json())}catch(e){return j({error:e.message},400)}const now=Date.now();
   await env.DB.prepare('INSERT INTO upload_drafts(owner,title,description,category,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,updated_at=excluded.updated_at').bind(user.id,d.title,d.description,d.category,now).run();return j({ok:true,updated_at:now});}
 }
 if(p==='/api/v8/collections'&&m==='GET'){
  const [rows,items]=await Promise.all([env.DB.prepare('SELECT id,title,created_at FROM saved_collections WHERE owner=? ORDER BY created_at DESC LIMIT 12').bind(user.id).all(),
   env.DB.prepare('SELECT i.collection_id,i.video_id,i.created_at FROM saved_collection_items i JOIN saved_collections c ON c.id=i.collection_id AND c.owner=i.owner WHERE i.owner=? ORDER BY i.created_at DESC LIMIT 2400').bind(user.id).all()]);
  const ids=[...new Set(items.results.map(x=>x.video_id))],visible=new Map((ids.length?await getVideos(env,user,null,false,user.id,200,null,ids):[]).map(v=>[v.id,v]));
  return j({collections:rows.results.map(c=>({...c,videos:items.results.filter(x=>x.collection_id===c.id&&visible.has(x.video_id)).map(x=>visible.get(x.video_id))}))});
 }
 if(p==='/api/v8/collections'&&m==='POST'){
  const data=await req.json(),title=typeof data.title==='string'?data.title.trim():'';
  if(!title||title.length>60)return j({error:'Informe um nome de até 60 caracteres.'},400);
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM saved_collections WHERE owner=?').bind(user.id).first();if(count.n>=12)return j({error:'Limite de 12 pastas.'},409);
  const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO saved_collections(id,owner,title,created_at) VALUES(?,?,?,?)').bind(id,user.id,title,Date.now()).run();return j({id,title},201);
 }
 const match=p.match(/^\/api\/v8\/collections\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 if(match){const [,id,videoId]=match,own=await env.DB.prepare('SELECT id FROM saved_collections WHERE id=? AND owner=?').bind(id,user.id).first();if(!own)return j({error:'Pasta não encontrada.'},404);
  if(!videoId&&m==='DELETE'){await env.DB.prepare('DELETE FROM saved_collections WHERE id=? AND owner=?').bind(id,user.id).run();return j({ok:true});}
  if(!videoId&&m==='PUT'){const data=await req.json(),title=typeof data.title==='string'?data.title.trim():'';if(!title||title.length>60)return j({error:'Informe um nome de até 60 caracteres.'},400);await env.DB.prepare('UPDATE saved_collections SET title=? WHERE id=? AND owner=?').bind(title,id,user.id).run();return j({ok:true});}
  if(videoId&&m==='DELETE'){await env.DB.prepare('DELETE FROM saved_collection_items WHERE collection_id=? AND owner=? AND video_id=?').bind(id,user.id,videoId).run();return j({ok:true});}
  if(videoId&&m==='PUT'){
   const v=await getReviewVideo(env,videoId);if(!activeVideo(v)||v.format!=='short'||await isBlocked(env,user.id,v.owner))return j({error:'Vídeo indisponível.'},404);
   const saved=await env.DB.prepare('SELECT 1 FROM saved_videos WHERE user_id=? AND video_id=?').bind(user.id,videoId).first();if(!saved)return j({error:'Salve o vídeo antes de adicionar à pasta.'},409);
   try{await env.DB.prepare('INSERT INTO saved_collection_items(collection_id,owner,video_id,created_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(id,user.id,videoId,Date.now()).run();}catch(e){if(e.code==='23503')return j({error:'Vídeo ou pasta não disponível.'},409);throw e}return j({ok:true});
  }
 }
 return j({error:'Rota não encontrada.'},404);
}

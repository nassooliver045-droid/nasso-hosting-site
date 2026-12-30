// Profile photos are deliberately tiny JPEGs; metadata is removed before storage.
function cleanAvatarV7(encoded,width=256,height=256,maxBytes=60000){
 if(typeof encoded!=='string'||encoded.length>Math.ceil(maxBytes/3)*4||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))throw Error('Use uma imagem JPEG de até '+Math.floor(maxBytes/1000)+' KB.');
 const input=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 if(input.length<32||input.length>maxBytes||input[0]!==255||input[1]!==216||input.at(-2)!==255||input.at(-1)!==217)throw Error('Imagem JPEG inválida.');
 let i=2,dimensions=false,scan=false;const pieces=[input.slice(0,2)];
 while(i<input.length-2){
  if(input[i]!==255)throw Error('JPEG inválido.');
  const start=i;while(input[i]===255)i++;const marker=input[i++];if(i+2>input.length)throw Error('JPEG inválido.');
  const len=(input[i]<<8)|input[i+1],end=i+len;if(len<2||end>input.length-2)throw Error('JPEG inválido.');
  // Only baseline JPEG from canvas, no EXIF, ICC, comments or embedded thumbnails.
  if(marker===192){if(dimensions||len<8)throw Error('JPEG inválido.');const h=(input[i+3]<<8)|input[i+4],w=(input[i+5]<<8)|input[i+6];if(w!==width||h!==height||input[i+2]!==8)throw Error('A imagem precisa ter '+width+' × '+height+' pixels.');dimensions=true;}
  else if([193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))throw Error('Exporte a foto pelo editor do YourClips.');
  if(marker===218){if(!dimensions)throw Error('JPEG inválido.');for(let p=end;p<input.length-2;p++){if(input[p]!==255)continue;const next=input[++p];if(next!==0&&!(next>=208&&next<=215))throw Error('JPEG inválido.');}pieces.push(input.slice(start));scan=true;break;}
  if([192,196,219,221].includes(marker))pieces.push(input.slice(start,end));
  else if(!((marker>=224&&marker<=239)||marker===254))throw Error('JPEG inválido.');
  i=end;
 }
 if(!scan||!dimensions)throw Error('JPEG inválido.');
 let output='';for(const chunk of pieces)for(const byte of chunk)output+=String.fromCharCode(byte);return btoa(output);
}
function v7Metadata(data){
 const title=typeof data.title==='string'?data.title.trim():'',description=typeof data.description==='string'?data.description.trim():null,category=data.category;
 if(!title||title.length>120||description===null||description.length>1500||!cats.includes(category)||typeof data.comments_open!=='boolean')throw Error('Confira título, descrição, categoria e comentários.');
 return {title,description,category,comments_open:data.comments_open?1:0};
}
async function v7Api(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const p=u.pathname,method=req.method;
 // Photo requests re-check the current profile and block relationship. No public cache.
 const avatar=p.match(/^\/api\/v7\/avatar\/([a-z0-9_.]{3,24})$/);
 if(avatar&&method==='GET'){
  const row=await env.DB.prepare("SELECT p.user_id,p.status,a.jpeg_base64 FROM profile_avatars a JOIN profiles p ON p.user_id=a.user_id WHERE p.handle=? COLLATE NOCASE").bind(avatar[1]).first();
  if(!row||row.status!=='active'||await isBlocked(env,user.id,row.user_id))return new Response(null,{status:404,headers:{'cache-control':'private, no-store'}});
  return new Response(Uint8Array.from(atob(row.jpeg_base64),c=>c.charCodeAt(0)),{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'"}});
 }
 const me=await profileOf(env,user.id);if(!me)return j({error:'Crie seu perfil.'},403);
 if(method==='GET'&&p==='/api/v7/history'){
  if(!me.personalized)return j({enabled:false,items:[]});
  const h=await env.DB.prepare("SELECT video_id,completion,updated_at FROM watch_history WHERE user_id=? AND dismissed=0 AND watched_seconds>0 ORDER BY updated_at DESC LIMIT 40").bind(user.id).all(),ids=h.results.map(x=>x.video_id);
  const visible=new Map((ids.length?await getVideos(env,user,null,false,null,40,null,ids):[]).map(v=>[v.id,v]));
  return j({enabled:true,items:h.results.filter(x=>visible.has(x.video_id)).map(x=>({video:visible.get(x.video_id),completion:Math.round(Math.min(1,Math.max(0,Number(x.completion)||0))*100),updated_at:x.updated_at}))});
 }
 if(method==='GET')return j({error:'Rota não encontrada.'},404);
 if(me.status!=='active')return j({error:'Sua conta está suspensa.'},403);
 if(!await rateAllow(env,user.id,'v7_write',20,60))return rateDenied();
 if(p==='/api/v7/avatar'&&method==='DELETE'){
  await env.DB.batch([env.DB.prepare('DELETE FROM profile_avatars WHERE user_id=?').bind(user.id),env.DB.prepare('UPDATE profiles SET avatar_version=NULL WHERE user_id=?').bind(user.id)]);return j({avatar_version:null});
 }
 if(p==='/api/v7/avatar'&&method==='PUT'){
  const data=await req.json();let jpeg;try{jpeg=cleanAvatarV7(data.jpeg)}catch(e){return j({error:e.message},400);}
  const now=Date.now();
  await env.DB.batch([env.DB.prepare('INSERT INTO profile_avatars(user_id,jpeg_base64,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET jpeg_base64=excluded.jpeg_base64,updated_at=excluded.updated_at').bind(user.id,jpeg,now),env.DB.prepare('UPDATE profiles SET avatar_version=? WHERE user_id=?').bind(now,user.id)]);return j({avatar_version:now});
 }
 const video=p.match(/^\/api\/v7\/(details|pin|comment-pin)\/([a-f0-9-]{36})$/);
 if(video&&method==='PUT'){
  const [,action,id]=video,v=await getReviewVideo(env,id);if(!v||v.owner!==user.id||v.format!=='short')return j({error:'Vídeo não encontrado.'},404);
  const data=await req.json();
  if(action==='details'){
   let clean;try{clean=v7Metadata(data)}catch(e){return j({error:e.message},400)}
   if(!['published','scheduled','hidden'].includes(v.moderation_status))return j({error:'Vídeo indisponível.'},409);
   await env.DB.prepare('UPDATE videos SET title=?,description=?,category=?,comments_open=? WHERE id=? AND owner=?').bind(clean.title,clean.description,clean.category,clean.comments_open,id,user.id).run();return j({ok:true,...clean});
  }
  if(action==='pin'){
   const slot=data.slot;if(slot!==null&&(!Number.isInteger(slot)||slot<1||slot>3))return j({error:'Escolha uma das três posições.'},400);
   if(slot!==null&&!activeVideo(v))return j({error:'Fixe apenas vídeos publicados.'},409);
   const current=slot===null?null:await env.DB.prepare('SELECT id FROM videos WHERE owner=? AND pin_slot=? AND id<>?').bind(user.id,slot,id).first();
   if(current)return j({error:'Posição ocupada. Remova o outro vídeo primeiro.'},409);
   try{await env.DB.prepare('UPDATE videos SET pin_slot=? WHERE id=? AND owner=?').bind(slot,id,user.id).run();}catch(e){if(e.code==='23505'||String(e).includes('UNIQUE'))return j({error:'Posição ocupada.'},409);throw e}
   return j({ok:true,pin_slot:slot});
  }
  if(action==='comment-pin'){
   const cid=data.comment_id;if(cid!==null&&!uuidV6(cid))return j({error:'Comentário inválido.'},400);
   if(cid!==null){if(!activeVideo(v))return j({error:'Vídeo indisponível.'},404);
    const row=await env.DB.prepare("SELECT c.id,c.user_id FROM comments c JOIN profiles p ON p.user_id=c.user_id WHERE c.id=? AND c.video_id=? AND c.parent_id IS NULL AND c.moderation_status='visible' AND p.status='active'").bind(cid,id).first();
    if(!row||await isBlocked(env,user.id,row.user_id))return j({error:'Comentário indisponível.'},404);}
   await env.DB.prepare('UPDATE videos SET pinned_comment_id=? WHERE id=? AND owner=?').bind(cid,id,user.id).run();return j({ok:true,pinned_comment_id:cid});
  }
 }
 return j({error:'Rota não encontrada.'},404);
}

// Creator hiding is distinct from platform moderation: restoring cannot undo admin-hidden status.
async function v19CreatorComments(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const m=u.pathname.match(/^\/api\/v19\/comments\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 if(!m)return j({error:'Rota não encontrada.'},404);
 const [,videoId,commentId]=m,profile=await profileOf(env,user.id);
 if(profile?.status!=='active')return j({error:'Perfil indisponível.'},403);
 const own=await env.DB.prepare("SELECT id FROM videos WHERE id=? AND owner=? AND format='short'").bind(videoId,user.id).first();
 if(!own)return j({error:'Vídeo não encontrado.'},404);
 if(req.method==='GET'&&!commentId){
  const rows=await env.DB.prepare("SELECT c.id,c.body,c.created_at,p.handle,p.display_name FROM comments c JOIN profiles p ON p.user_id=c.user_id WHERE c.video_id=? AND c.moderation_status='creator_hidden' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=c.user_id) OR (b.blocked_id=? AND b.blocker_id=c.user_id)) ORDER BY c.created_at DESC,c.id DESC LIMIT 50").bind(videoId,user.id,user.id).all();
  return j({items:rows.results,limit:50});
 }
 if(req.method!=='PUT'||!commentId)return j({error:'Ação indisponível.'},405);
 const b=await req.json();if(typeof b?.hidden!=='boolean')return j({error:'Informe a ação.'},400);
 if(!await rateAllow(env,user.id,'creator_comment_moderation',30,60))return rateDenied();
 const current=b.hidden?'visible':'creator_hidden',next=b.hidden?'creator_hidden':'visible';
 const result=await env.DB.prepare("UPDATE comments c SET moderation_status=? WHERE c.id=? AND c.video_id=? AND c.moderation_status=? AND EXISTS(SELECT 1 FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.id=c.video_id AND v.owner=? AND p.status='active')").bind(next,commentId,videoId,current,user.id).run();
 return Number(result.meta?.changes??result.changes??0)>0?j({ok:true,hidden:b.hidden}):j({error:'Comentário indisponível ou já revisado pela moderação.'},409);
}

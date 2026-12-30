// All social records are keyed to the authenticated site-scoped identity.
const dmModes=['everyone','following','nobody'];
async function isBlocked(env,a,b){if(!a||!b||a===b)return false;return !!(await env.DB.prepare('SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(a,b,b,a).first());}
async function rateAllow(env,userId,action,limit,seconds=60){
 const window=Math.floor(Date.now()/(seconds*1000))*seconds*1000;
 const result=await env.DB.prepare('INSERT INTO social_rate_limits(user_id,action,window_start,count) VALUES(?,?,?,1) ON CONFLICT(user_id,action,window_start) DO UPDATE SET count=count+1 RETURNING count').bind(userId,action,window).first();
 if(result.count===1)await env.DB.prepare('DELETE FROM social_rate_limits WHERE user_id=? AND window_start<?').bind(userId,Date.now()-2*86400000).run();
 return result.count<=limit;
}
const rateDenied=()=>j({error:'Muitas ações em pouco tempo. Aguarde e tente novamente.'},429);
function noticeStatement(env,to,actor,kind,target,dedupe=null){
 return env.DB.prepare('INSERT OR IGNORE INTO notifications(id,user_id,actor_id,kind,target_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),to,actor,kind,target,dedupe,Date.now());
}
async function notifySocial(env,to,actor,kind,target,dedupe=null){
 if(!to||to===actor||await isBlocked(env,to,actor))return;
 try{const result=await noticeStatement(env,to,actor,kind,target,dedupe).run();if(Number(result.meta?.changes??result.changes??0)>0&&env.PUSH)void env.PUSH.send(to).catch(()=>{});}catch(e){console.error('Notification creation failed',String(e));}
}
// Only mentions written into a published comment; bounded, distinct, eligible accounts.
function v19MentionHandles(body){return [...new Set([...String(body||'').matchAll(/(?<![\p{L}\p{N}_.@])@([a-z0-9_.]{3,24})(?![a-z0-9_.])/giu)].map(m=>m[1].toLowerCase()))].slice(0,3);}
async function v19NotifyMentions(env,body,actor,owner,videoId,commentId,already=[]){
 for(const handle of v19MentionHandles(body)){
  const p=await env.DB.prepare("SELECT user_id FROM profiles WHERE handle=? COLLATE NOCASE AND status='active'").bind(handle).first();
  if(!p||p.user_id===actor||already.includes(p.user_id)||await isBlocked(env,owner,p.user_id))continue;
  await notifySocial(env,p.user_id,actor,'mention',videoId,'mention:'+commentId);
 }
}
async function dmPermission(env,from,to){
 if(!from||!to||from.user_id===to.user_id)return {allowed:false,reason:'Escolha outro perfil.'};
 if(from.status!=='active')return {allowed:false,reason:'Sua conta está suspensa.'};
 if(to.status!=='active')return {allowed:false,reason:'Este perfil está indisponível.'};
 if(await isBlocked(env,from.user_id,to.user_id))return {allowed:false,reason:'Uma das contas bloqueou a comunicação.'};
 if(to.dm_policy==='nobody')return {allowed:false,reason:'Este perfil não recebe mensagens.'};
 if(to.dm_policy==='following'&&!(await env.DB.prepare('SELECT 1 FROM follows WHERE user_id=? AND creator_id=?').bind(to.user_id,from.user_id).first()))return {allowed:false,reason:'Este perfil só recebe mensagens de pessoas que segue.'};
 return {allowed:true};
}
const publicPeer=p=>({handle:p.handle,display_name:p.display_name,status:p.status});
const notificationFilters="n.user_id=? AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=n.user_id AND b.blocked_id=n.actor_id) OR (b.blocker_id=n.actor_id AND b.blocked_id=n.user_id))";
async function socialSummary(env,userId){
 const [n,m]=await Promise.all([env.DB.prepare('SELECT COUNT(*) AS n FROM notifications n WHERE '+notificationFilters+' AND n.read_at IS NULL').bind(userId).first(),env.DB.prepare("SELECT COUNT(*) AS n FROM direct_messages m WHERE m.recipient_id=? AND m.read_at IS NULL AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=m.recipient_id AND b.blocked_id=m.sender_id) OR (b.blocker_id=m.sender_id AND b.blocked_id=m.recipient_id))").bind(userId).first()]);
 return {notifications:n.n,messages:m.n};
}
async function socialApi(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const path=u.pathname,method=req.method;
 if(path==='/api/social/summary'&&method==='GET')return j(await socialSummary(env,user.id));
 const me=await profileOf(env,user.id);if(!me)return j({error:'Crie seu perfil para usar esta área.'},403);
 if(path==='/api/social/preferences'&&method==='PUT'){
  const data=await req.json();if(!dmModes.includes(data.dm_policy))return j({error:'Preferência inválida.'},400);
  await env.DB.prepare('UPDATE profiles SET dm_policy=? WHERE user_id=?').bind(data.dm_policy,user.id).run();return j({dm_policy:data.dm_policy});
 }
 if(path==='/api/social/notifications'&&method==='GET'){
  const offset=Math.max(0,Math.min(10000,Number.parseInt(u.searchParams.get('offset'))||0)),mode=u.searchParams.get('filter');
  const extra=mode==='unread'?' AND n.read_at IS NULL':mode==='mentions'?" AND n.kind IN ('mention','video_reply')":mode==='messages'?" AND n.kind='message'":mode==='interactions'?" AND n.kind IN ('like','comment','reply','follow','mention','video_reply')":mode==='moderation'?" AND n.kind IN ('moderation_video','moderation_user','moderation_report')":'';
  const cursor=u.searchParams.get('before'),id=u.searchParams.get('before_id'),before=Number(cursor);
  if((cursor!==null||id!==null)&&(!cursor||!Number.isSafeInteger(before)||before<0||!id||!/^[a-f0-9-]{36}$/i.test(id)))return j({error:'Cursor inválido.'},400);
  const bound=cursor!==null?[user.id,before,before,id]:[user.id,offset],pagination=cursor!==null?' AND (n.created_at<? OR (n.created_at=? AND n.id<?)) ORDER BY n.created_at DESC,n.id DESC LIMIT 51':' ORDER BY n.created_at DESC,n.id DESC LIMIT 51 OFFSET ?';
  const rows=await env.DB.prepare("SELECT n.id,n.kind,n.target_id,n.created_at,n.read_at,p.handle,p.display_name,v.title AS video_title FROM notifications n LEFT JOIN profiles p ON p.user_id=n.actor_id LEFT JOIN videos v ON n.kind IN ('like','comment','reply','mention','video_reply','moderation_video') AND v.id=n.target_id WHERE "+notificationFilters+extra+pagination).bind(...bound).all();
  const items=rows.results.slice(0,50),last=items.at(-1);return j({items,more:rows.results.length>50,next:rows.results.length>50&&last?{before:last.created_at,before_id:last.id}:null,...await socialSummary(env,user.id)});
 }
 if(path==='/api/social/notifications/read'&&method==='PUT'){
  const data=await req.json(),now=Date.now();if(data.all===true)await env.DB.prepare('UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE user_id=?').bind(now,user.id).run();else if(typeof data.id==='string')await env.DB.prepare('UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE user_id=? AND id=?').bind(now,user.id,data.id).run();else return j({error:'Notificação inválida.'},400);return j(await socialSummary(env,user.id));
 }
 if(path==='/api/social/inbox'&&method==='GET'){
  const rows=await env.DB.prepare("WITH conversations AS (SELECT CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END AS peer,MAX(created_at) AS latest FROM direct_messages WHERE sender_id=? OR recipient_id=? GROUP BY peer) SELECT p.handle,p.display_name,p.status,c.latest,(SELECT body FROM direct_messages m WHERE (m.sender_id=? AND m.recipient_id=p.user_id) OR (m.sender_id=p.user_id AND m.recipient_id=?) ORDER BY m.created_at DESC,m.id DESC LIMIT 1) AS preview,(SELECT COUNT(*) FROM direct_messages m WHERE m.sender_id=p.user_id AND m.recipient_id=? AND m.read_at IS NULL) AS unread,EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?)) AS blocked FROM conversations c JOIN profiles p ON p.user_id=c.peer ORDER BY c.latest DESC LIMIT 100").bind(user.id,user.id,user.id,user.id,user.id,user.id,user.id,user.id).all();
  return j({items:rows.results,...await socialSummary(env,user.id)});
 }
 if(path==='/api/social/search'&&method==='GET'){
  const q=safe(u.searchParams.get('q')).replace(/^@/,'').slice(0,48);if(q.length<2)return j({items:[]});
  const rows=await env.DB.prepare("SELECT p.handle,p.display_name,p.status FROM profiles p WHERE p.user_id<>? AND p.status='active' AND (p.handle LIKE ? OR p.display_name LIKE ?) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?)) ORDER BY p.handle LIMIT 25").bind(user.id,'%'+q+'%','%'+q+'%',user.id,user.id).all();return j({items:rows.results});
 }
 if(path==='/api/social/blocks'&&method==='GET'){
  const rows=await env.DB.prepare('SELECT p.handle,p.display_name,b.created_at FROM user_blocks b JOIN profiles p ON p.user_id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC LIMIT 200').bind(user.id).all();return j({items:rows.results});
 }
 const match=path.match(/^\/api\/social\/(thread|block)\/([a-zA-Z0-9_.]{3,24})$/);
 if(!match)return j({error:'Rota não encontrada.'},404);
 const [,type,handle]=match,peer=await env.DB.prepare('SELECT * FROM profiles WHERE handle=? COLLATE NOCASE').bind(handle).first();
 if(!peer||peer.user_id===user.id)return j({error:'Perfil não encontrado.'},404);
 if(type==='block'&&method==='PUT'){
  const body=await req.json();if(typeof body.blocked!=='boolean')return j({error:'Escolha uma ação válida.'},400);
  if(body.blocked){await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO user_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)').bind(user.id,peer.user_id,Date.now()),env.DB.prepare('DELETE FROM follows WHERE (user_id=? AND creator_id=?) OR (user_id=? AND creator_id=?)').bind(user.id,peer.user_id,peer.user_id,user.id)]);}else await env.DB.prepare('DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?').bind(user.id,peer.user_id).run();
  return j({blocked:body.blocked});
 }
 if(type==='thread'&&method==='GET'){
  const before=Math.min(Date.now()+1000,Math.max(0,Number(u.searchParams.get('before'))||Date.now()+1000)),beforeId=u.searchParams.get('before_id');
  const cursor=beforeId&&/^[a-f0-9-]{36}$/.test(beforeId)&&u.searchParams.has('before');
  const data=await env.DB.prepare('SELECT id,sender_id,body,created_at,read_at FROM direct_messages WHERE ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) AND '+(cursor?'(created_at<? OR (created_at=? AND id<?))':'created_at<?')+' ORDER BY created_at DESC,id DESC LIMIT 61').bind(user.id,peer.user_id,peer.user_id,user.id,before,...(cursor?[before,beforeId]:[])).all();
  const permission=await dmPermission(env,me,peer),blockedByMe=!!(await env.DB.prepare('SELECT 1 FROM user_blocks WHERE blocker_id=? AND blocked_id=?').bind(user.id,peer.user_id).first());
  const more=data.results.length>60;return j({peer:publicPeer(peer),permission,blockedByMe,more,items:data.results.slice(0,60).reverse().map(m=>({id:m.id,own:m.sender_id===user.id,body:m.body,created_at:m.created_at,read_at:m.read_at}))});
 }
 if(type==='thread'&&method==='PUT'){
  const now=Date.now();await env.DB.batch([env.DB.prepare('UPDATE direct_messages SET read_at=COALESCE(read_at,?) WHERE sender_id=? AND recipient_id=?').bind(now,peer.user_id,user.id),env.DB.prepare("UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE user_id=? AND actor_id=? AND kind='message'").bind(now,user.id,peer.user_id)]);return j(await socialSummary(env,user.id));
 }
 if(type==='thread'&&method==='POST'){
  const permission=await dmPermission(env,me,peer);if(!permission.allowed)return j({error:permission.reason},403);
  const data=await req.json(),body=safe(data.body);if(!body||body.length>1000)return j({error:'Escreva uma mensagem de até 1.000 caracteres.'},400);
  if(!await rateAllow(env,user.id,'dm_minute',20,60)||!await rateAllow(env,user.id,'dm_hour',150,3600))return rateDenied();
  const id=crypto.randomUUID(),now=Date.now();await env.DB.batch([env.DB.prepare('INSERT INTO direct_messages(id,sender_id,recipient_id,body,created_at) VALUES(?,?,?,?,?)').bind(id,user.id,peer.user_id,body,now),noticeStatement(env,peer.user_id,user.id,'message',id,id)]);if(env.PUSH)void env.PUSH.send(peer.user_id).catch(()=>{});
  return j({message:{id,own:true,body,created_at:now,read_at:null}},201);
 }
 return j({error:'Rota não encontrada.'},404);
}
function pageResponse(html,allowCapture=false){
 const nonce=crypto.randomUUID().replaceAll('-','');
 if(!html.includes('rel="icon"'))html=html.replace('<meta charset="utf-8">','<meta charset="utf-8">'+ '<link rel="icon" type="image/png" href="/yourclips-icon-v51-192.png">');
 return new Response(html.replace('<script>','<script nonce="'+nonce+'">'),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','permissions-policy':allowCapture?'camera=(self), microphone=(self), geolocation=()':'camera=(), microphone=(), geolocation=()','content-security-policy':"default-src 'self'; script-src 'nonce-"+nonce+"'; worker-src 'self'; manifest-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"}});
}
async function viewOnce(env,userId,id){
 if(env.V16_RECORD_VIEW)return env.V16_RECORD_VIEW(userId,id);
 const window=Math.floor(Date.now()/86400000)*86400000;
 const insert=await env.DB.prepare('INSERT OR IGNORE INTO video_view_windows(viewer_id,video_id,window_start) VALUES(?,?,?)').bind(userId,id,window).run();
 const changed=Number(insert.meta?.changes??insert.changes??0);
 if(changed>0){await env.DB.prepare('UPDATE videos SET views=views+1 WHERE id=?').bind(id).run();await env.DB.prepare('DELETE FROM video_view_windows WHERE viewer_id=? AND window_start<?').bind(userId,Date.now()-2*86400000).run();}return changed>0;
}

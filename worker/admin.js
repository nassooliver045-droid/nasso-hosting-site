const V14_PRIORITY_SQL="category IN ('Violência ou conteúdo perigoso','Assédio ou discurso de ódio','Spam ou golpe')";
const REPORT_CATEGORIES=['Spam ou golpe','Assédio ou discurso de ódio','Conteúdo inadequado','Violência ou conteúdo perigoso','Direitos autorais','Desinformação','Outros'];
const isAdmin=(req,env,user)=>!!(user?.id&&env.VERTICE_ADMIN_EMAIL&&safe(req.headers.get('oai-authenticated-user-email')).toLowerCase()===safe(env.VERTICE_ADMIN_EMAIL).toLowerCase());
const activeVideo=(v)=>v&&v.moderation_status==='published'&&v.owner_status==='active';
const adminPage=(data,total,offset)=>({items:data,total,offset,limit:50});
const audit=(env,user,type,id,action,reason)=>env.DB.prepare('INSERT INTO moderation_audit(id,admin_id,target_type,target_id,action,reason,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user.id,type,id,action,reason,Date.now());
async function getReviewVideo(env,id){return await env.DB.prepare("SELECT v.*,p.status AS owner_status FROM videos v LEFT JOIN profiles p ON p.user_id=v.owner WHERE v.id=?").bind(id).first();}
// One byte range only; validate numeric bounds before opening storage.
function mediaRange(range,size){
 if(!Number.isSafeInteger(size)||size<=0)return null;
 if(!range)return {start:0,end:size-1,partial:false};
 const m=range.match(/^bytes=(\d*)-(\d*)$/);if(!m||(!m[1]&&!m[2]))return null;
 const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;
 if(a!==null&&!Number.isSafeInteger(a)||b!==null&&!Number.isSafeInteger(b))return null;
 if(a===null&&b===0)return null;
 const start=a===null?Math.max(0,size-b):a,end=a===null||b===null?size-1:Math.min(b,size-1);
 return start<0||start>=size||start>end?null:{start,end,partial:true};
}
async function serveVideo(req,env,id,video=null){
 // In the portable adapter, validated immutable upload size/mime are in the
 // video row already loaded for access control. Avoid a second S3 HEAD per range.
 const recorded=req.method!=='HEAD'&&env.MEDIA_DB_METADATA&&video&&Number.isSafeInteger(Number(video.bytes))&&Number(video.bytes)>0&&['video/mp4','video/webm','video/quicktime'].includes(video.mime);
 const head=recorded?{size:Number(video.bytes),writeHttpMetadata(h){h.set('content-type',video.mime)}}:await env.BUCKET.head('videos/'+id);
 if(!head)return j({error:'Vídeo não encontrado'},404);
 const r=mediaRange(req.headers.get('range'),head.size);if(!r)return new Response(null,{status:416,headers:{'content-range':'bytes */'+head.size,'accept-ranges':'bytes','cache-control':'private, no-store'}});
 const {start,end,partial}=r,length=end-start+1;
 const headers=new Headers();head.writeHttpMetadata(headers);headers.set('accept-ranges','bytes');headers.set('content-length',String(length));headers.set('cache-control','private, no-store');headers.set('x-content-type-options','nosniff');if(partial)headers.set('content-range','bytes '+start+'-'+end+'/'+head.size);
 if(req.method==='HEAD')return new Response(null,{status:partial?206:200,headers});
 const obj=await env.BUCKET.get('videos/'+id,{range:{offset:start,length},...(recorded?{expectedSize:head.size}:{})});if(!obj)return j({error:'Vídeo não encontrado'},404);
 return new Response(obj.body,{status:partial?206:200,headers});
}
async function reportCreate(req,env,user){
 if(!user)return j({error:'Entre em sua conta para denunciar.'},401);
 const profile=await profileOf(env,user.id);if(!profile||profile.status!=='active')return j({error:'Crie um perfil ativo para denunciar.'},403);
 const data=await req.json(),type=safe(data.type),category=safe(data.category),detail=safe(data.detail).slice(0,800);let id=safe(data.id),target;
 if(!REPORT_CATEGORIES.includes(category)||!['video','comment','user','message'].includes(type)||!id)return j({error:'Escolha o motivo da denúncia.'},400);
 if(type==='video'){target=await getReviewVideo(env,id);if(!activeVideo(target))return j({error:'Vídeo não encontrado.'},404);if(target.owner===user.id)return j({error:'Não é possível denunciar seu próprio vídeo.'},400);}
 if(type==='comment'){target=await env.DB.prepare("SELECT c.*,v.moderation_status AS video_status,COALESCE(p.status,'active') AS author_status,COALESCE(o.status,'active') AS owner_status FROM comments c JOIN videos v ON v.id=c.video_id LEFT JOIN profiles p ON p.user_id=c.user_id LEFT JOIN profiles o ON o.user_id=v.owner WHERE c.id=?").bind(id).first();if(!target||target.moderation_status!=='visible'||target.video_status!=='published'||target.author_status!=='active'||target.owner_status!=='active')return j({error:'Comentário não encontrado.'},404);if(target.user_id===user.id)return j({error:'Não é possível denunciar seu próprio comentário.'},400);}
 if(type==='user'){target=await env.DB.prepare('SELECT user_id,status FROM profiles WHERE handle=? COLLATE NOCASE').bind(id).first();if(!target||target.status!=='active')return j({error:'Perfil não encontrado.'},404);id=target.user_id;if(id===user.id)return j({error:'Não é possível denunciar seu próprio perfil.'},400);}
 if(type==='message'){target=await env.DB.prepare('SELECT id,sender_id,recipient_id FROM direct_messages WHERE id=? AND recipient_id=?').bind(id,user.id).first();if(!target)return j({error:'Mensagem não encontrada.'},404);}
 if(!await rateAllow(env,user.id,'report',8,3600))return rateDenied();
 try{await env.DB.prepare('INSERT INTO reports(id,reporter_id,target_type,target_id,category,detail,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user.id,type,id,category,detail,Date.now()).run();}catch(e){if(String(e).includes('UNIQUE'))return j({error:'Você já possui uma denúncia aberta sobre este conteúdo.'},409);throw e;}return j({ok:true},201);
}
async function adminApi(req,env,user,u){
 if(!isAdmin(req,env,user))return j({error:'Acesso restrito ao administrador.'},403);
 const p=u.pathname,method=req.method;
 const cover=p.match(/^\/api\/admin\/cover\/([a-f0-9-]{36})$/);
 if(cover&&['GET','PUT'].includes(method)){
  const id=cover[1],row=await env.DB.prepare('SELECT c.jpeg_base64,v.owner FROM video_covers c JOIN videos v ON v.id=c.video_id WHERE c.video_id=?').bind(id).first();
  if(!row)return j({error:'Capa não encontrada.'},404);
  if(method==='GET')return v8ImageResponse(row.jpeg_base64);
  const data=await req.json(),reason=safe(data.reason).slice(0,500);if(!reason)return j({error:'Informe a justificativa.'},400);
  await env.DB.batch([env.DB.prepare('DELETE FROM video_covers WHERE video_id=?').bind(id),audit(env,user,'video',id,'cover_removed',reason),noticeStatement(env,row.owner,null,'moderation_video',id)]);return j({ok:true});
 }
 const avatar=p.match(/^\/api\/admin\/avatar\/([a-z0-9_.]{3,24})$/);
 if(avatar&&['GET','PUT'].includes(method)){
  const row=await env.DB.prepare("SELECT p.user_id,a.jpeg_base64 FROM profile_avatars a JOIN profiles p ON p.user_id=a.user_id WHERE p.handle=? COLLATE NOCASE").bind(avatar[1]).first();if(!row)return j({error:'Foto não encontrada.'},404);
  if(method==='GET')return new Response(Uint8Array.from(atob(row.jpeg_base64),c=>c.charCodeAt(0)),{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'"}});
  const data=await req.json(),reason=safe(data.reason).slice(0,500);if(!reason)return j({error:'Informe a justificativa.'},400);
  await env.DB.batch([env.DB.prepare('DELETE FROM profile_avatars WHERE user_id=?').bind(row.user_id),env.DB.prepare('UPDATE profiles SET avatar_version=NULL WHERE user_id=?').bind(row.user_id),audit(env,user,'user',row.user_id,'avatar_removed',reason),noticeStatement(env,row.user_id,null,'moderation_user',row.user_id)]);return j({ok:true});
 }
 if(p==='/api/admin/moderation-queue'&&method==='GET'){
  const now=Date.now(),r=await env.DB.prepare("SELECT target_type,COUNT(*) AS pending,COUNT(*) FILTER(WHERE "+V14_PRIORITY_SQL+") AS priority,COUNT(*) FILTER(WHERE created_at<=?) AS overdue,MIN(created_at) AS oldest FROM reports WHERE status='open' GROUP BY target_type ORDER BY target_type").bind(now-86400000).all();
  return j({as_of:now,items:r.results});
 }
 if(p==='/api/admin/overview'&&method==='GET'){
  const [users,videos,comments,likes,reports,activity]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(status='active'),0) AS active,COALESCE(SUM(status='suspended'),0) AS suspended FROM profiles").first(),
   env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(v.moderation_status='published' AND COALESCE(p.status,'active')='active'),0) AS published,COALESCE(SUM(v.moderation_status='hidden'),0) AS hidden,COALESCE(SUM(v.views),0) AS views,COALESCE(SUM(v.bytes),0) AS bytes FROM videos v LEFT JOIN profiles p ON p.user_id=v.owner WHERE v.format='short'").first(),
   env.DB.prepare('SELECT COUNT(*) AS total FROM comments').first(),env.DB.prepare('SELECT COUNT(*) AS total FROM likes').first(),
   env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(status='open'),0) AS open,COALESCE(SUM(status='resolved'),0) AS resolved,COALESCE(SUM(status='dismissed'),0) AS dismissed FROM reports").first(),
   env.DB.prepare('SELECT target_type,action,reason,created_at FROM moderation_audit ORDER BY created_at DESC LIMIT 8').all()
  ]);
  const since=Date.now()-7*86400000;const [posts,joins,complaints]=await Promise.all(['videos','profiles','reports'].map(table=>env.DB.prepare('SELECT date(created_at/1000,\'unixepoch\') AS day,COUNT(*) AS n FROM '+table+' WHERE created_at>=? GROUP BY day').bind(since).all()));
  const days=Array.from({length:7},(_,i)=>{const day=new Date(Date.now()-(6-i)*86400000).toISOString().slice(0,10);return {day,videos:posts.results.find(x=>x.day===day)?.n||0,users:joins.results.find(x=>x.day===day)?.n||0,reports:complaints.results.find(x=>x.day===day)?.n||0}});
  const day=new Date().toISOString().slice(0,10),week=new Date(Date.now()-6*86400000).toISOString().slice(0,10);
  const [activeToday,activeWeek,firstFeed,landing,weekViews,saves,returning]=await Promise.all([
   env.DB.prepare('SELECT COUNT(*) AS n FROM beta_active_daily WHERE day=?').bind(day).first(),
   env.DB.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM beta_active_daily WHERE day>=? AND day<=?').bind(week,day).first(),
   env.DB.prepare('SELECT COUNT(*) AS n FROM beta_first_feed').first(),
   env.DB.prepare('SELECT COALESCE(SUM(loads),0) AS n FROM beta_landing_daily WHERE day>=? AND day<=?').bind(week,day).first(),
   env.DB.prepare('SELECT COALESCE(SUM(views),0) AS n FROM video_daily_views WHERE day>=? AND day<=?').bind(week,day).first(),
   env.DB.prepare('SELECT COUNT(*) AS n FROM saved_videos').first(),
   env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT user_id FROM beta_active_daily WHERE day>=? AND day<=? GROUP BY user_id HAVING COUNT(*)>=2) a').bind(week,day).first()
  ]);
  const growth={day,week,active_today:activeToday.n,active_week:activeWeek.n,first_feed:firstFeed.n,landing_loads:landing.n,views_week:weekViews.n,saves:saves.n,returning_week:returning.n};
  const beta=env.BETA_STATUS?await env.BETA_STATUS():null;
  const review=await env.DB.prepare("SELECT COUNT(*) AS pending,COALESCE(SUM(CASE WHEN "+V14_PRIORITY_SQL+" THEN 1 ELSE 0 END),0) AS priority,COALESCE(SUM(CASE WHEN created_at<? THEN 1 ELSE 0 END),0) AS overdue,MIN(created_at) AS oldest FROM reports WHERE status='open'").bind(Date.now()-24*3600000).first();
  const founders=await env.DB.prepare("SELECT COUNT(*) AS n FROM founder_members f JOIN profiles p ON p.user_id=f.user_id WHERE p.status='active'").first();
  return j({users,videos,comments:comments.total,likes:likes.total,reports,activity:activity.results,days,beta,growth,review,founders:founders.n});
 }
 const list=p.match(/^\/api\/admin\/(users|videos|comments|reports|audit)$/);
 if(list&&method==='GET'){
  const section=list[1],status=safe(u.searchParams.get('status')),q=safe(u.searchParams.get('q')).slice(0,100),offset=Math.max(0,Math.min(100000,Number.parseInt(u.searchParams.get('offset'))||0));let where=[],args=[],from,select,order;
  if(section==='users'){from='profiles p';select='p.user_id AS id,p.handle,p.display_name,p.status,p.moderation_reason,p.created_at,p.avatar_version,(SELECT COUNT(*) FROM videos v WHERE v.owner=p.user_id) AS videos,(SELECT COUNT(*) FROM follows f WHERE f.creator_id=p.user_id) AS followers';order='p.created_at DESC';if(['active','suspended'].includes(status)){where.push('p.status=?');args.push(status)}if(q){where.push('(p.handle LIKE ? OR p.display_name LIKE ? OR p.user_id=?)');args.push('%'+q+'%','%'+q+'%',q)}}
  if(section==='videos'){from='videos v LEFT JOIN profiles p ON p.user_id=v.owner';select="v.id,v.title,v.category,v.format,v.views,v.bytes,v.created_at,v.moderation_status AS status,v.moderation_reason,COALESCE(p.display_name,v.author) AS author,p.handle,p.status AS owner_status";order='v.created_at DESC';if(['published','hidden'].includes(status)){where.push('v.moderation_status=?');args.push(status)}if(q){where.push('(v.title LIKE ? OR p.handle LIKE ? OR v.id=?)');args.push('%'+q+'%','%'+q+'%',q)}}
  if(section==='comments'){from='comments c LEFT JOIN profiles p ON p.user_id=c.user_id LEFT JOIN videos v ON v.id=c.video_id';select='c.id,c.video_id,c.body,c.created_at,c.moderation_status AS status,c.moderation_reason,COALESCE(p.display_name,c.author) AS author,p.handle,v.title';order='c.created_at DESC';if(['visible','hidden','creator_hidden'].includes(status)){where.push('c.moderation_status=?');args.push(status)}if(q){where.push('(c.body LIKE ? OR p.handle LIKE ? OR c.id=? OR c.video_id=?)');args.push('%'+q+'%','%'+q+'%',q,q)}}
  if(section==='reports'){const kind=u.searchParams.get('kind');if(['video','comment','user','message'].includes(kind)){where.push('r.target_type=?');args.push(kind)}from="reports r LEFT JOIN profiles p ON p.user_id=r.reporter_id LEFT JOIN videos v ON r.target_type='video' AND v.id=r.target_id LEFT JOIN comments c ON r.target_type='comment' AND c.id=r.target_id LEFT JOIN profiles t ON r.target_type='user' AND t.user_id=r.target_id LEFT JOIN direct_messages m ON r.target_type='message' AND m.id=r.target_id";select="r.id,r.target_type,r.target_id,r.category,r.detail,r.status,r.created_at,r.reviewed_at,r.review_note,p.handle AS reporter,COALESCE(v.title,c.body,t.display_name,m.body,'Conteúdo não disponível') AS target";order="CASE WHEN r.status='open' THEN 0 ELSE 1 END,CASE WHEN r.status='open' AND r."+V14_PRIORITY_SQL+" THEN 0 ELSE 1 END,CASE WHEN r.status='open' THEN r.created_at END ASC,r.created_at DESC";if(['open','resolved','dismissed'].includes(status)){where.push('r.status=?');args.push(status)}if(q){where.push('(r.category LIKE ? OR r.detail LIKE ? OR r.id=? OR r.target_id=?)');args.push('%'+q+'%','%'+q+'%',q,q)}}
  if(section==='audit'){from='moderation_audit a';select='a.id,a.target_type,a.target_id,a.action,a.reason,a.created_at';order='a.created_at DESC';if(q){where.push('(a.reason LIKE ? OR a.target_id=?)');args.push('%'+q+'%',q)}}
  const filter=where.length?' WHERE '+where.join(' AND '):'';const total=await env.DB.prepare('SELECT COUNT(*) AS n FROM '+from+filter).bind(...args).first();const rows=await env.DB.prepare('SELECT '+select+' FROM '+from+filter+' ORDER BY '+order+' LIMIT 50 OFFSET ?').bind(...args,offset).all();return j(adminPage(rows.results,total.n,offset));
 }
 const media=p.match(/^\/api\/admin\/media\/([a-f0-9-]+)$/);if(media&&['GET','HEAD'].includes(method)){const video=await getReviewVideo(env,media[1]);if(!video)return j({error:'Vídeo não encontrado'},404);return serveVideo(req,env,media[1],video);}
 const target=p.match(/^\/api\/admin\/(users|videos|comments|reports)\/([^/]+)$/);
 if(target&&method==='PUT'){
  const type=target[1],id=decodeURIComponent(target[2]),data=await req.json(),status=safe(data.status),reason=safe(data.reason).slice(0,500);
  if(!reason)return j({error:'Informe a justificativa da ação.'},400);
  let row,update,kind;
  if(type==='users'){if(!['active','suspended'].includes(status))return j({error:'Status inválido.'},400);if(id===user.id)return j({error:'O administrador não pode suspender ou alterar sua própria conta.'},403);row=await env.DB.prepare('SELECT status FROM profiles WHERE user_id=?').bind(id).first();update=env.DB.prepare('UPDATE profiles SET status=?,moderation_reason=? WHERE user_id=?').bind(status,reason,id);kind='user'}
  if(type==='videos'){if(!['published','hidden'].includes(status))return j({error:'Status inválido.'},400);row=await env.DB.prepare('SELECT moderation_status AS status,scheduled_at FROM videos WHERE id=?').bind(id).first();if(row?.scheduled_at>Date.now()&&status==='published')return j({error:'Aguarde a data agendada.'},409);update=env.DB.prepare('UPDATE videos SET moderation_status=?,moderation_reason=? WHERE id=?').bind(status,reason,id);kind='video'}
  if(type==='comments'){if(!['visible','hidden'].includes(status))return j({error:'Status inválido.'},400);row=await env.DB.prepare('SELECT moderation_status AS status FROM comments WHERE id=?').bind(id).first();update=env.DB.prepare('UPDATE comments SET moderation_status=?,moderation_reason=? WHERE id=?').bind(status,reason,id);kind='comment'}
  if(type==='reports'){if(!['resolved','dismissed'].includes(status))return j({error:'Status inválido.'},400);row=await env.DB.prepare('SELECT status FROM reports WHERE id=?').bind(id).first();if(row&&row.status!=='open')return j({error:'Esta denúncia já foi analisada.'},409);update=env.DB.prepare('UPDATE reports SET status=?,review_note=?,reviewed_at=?,reviewed_by=? WHERE id=? AND status=\'open\'').bind(status,reason,Date.now(),user.id,id);kind='report'}
  if(!row)return j({error:'Registro não encontrado.'},404);if(row.status===status)return j({error:'O registro já está neste estado.'},409);
  const statements=[update,audit(env,user,kind,id,status,reason)];if(type==='users')statements.push(noticeStatement(env,id,null,'moderation_user',id));if(type==='videos'){const v=await env.DB.prepare('SELECT owner FROM videos WHERE id=?').bind(id).first();if(v)statements.push(noticeStatement(env,v.owner,null,'moderation_video',id));}if(type==='reports'){const r=await env.DB.prepare('SELECT reporter_id FROM reports WHERE id=?').bind(id).first();if(r)statements.push(noticeStatement(env,r.reporter_id,null,'moderation_report',id));}await env.DB.batch(statements);return j({ok:true});
 }
 return j({error:'Rota administrativa não encontrada.'},404);
}

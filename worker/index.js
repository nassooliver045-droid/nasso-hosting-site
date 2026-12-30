const j=(val,status=200)=>Response.json(val,{status,headers:{'cache-control':'no-store'}});
const safe=s=>String(s??'').trim();
const cats=['Entretenimento','Ciência','Tecnologia','Viagem','Gastronomia','Esportes','Games','Educação','Música','Estilo de vida','Outros'];
function identity(req){const id=req.headers.get('oai-authenticated-user-id');let name=req.headers.get('oai-authenticated-user-full-name')||req.headers.get('oai-authenticated-user-email')?.split('@')[0]||'Criador';if(req.headers.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8')try{name=decodeURIComponent(name)}catch{}return id?{id,name}:null;}
// Reads container duration metadata without decoding the video.
function videoDuration(buffer,mime){
  const d=new DataView(buffer),n=d.byteLength;
  try{
    if(mime==='video/mp4'||mime==='video/quicktime'){
      function find(start,end,type){for(let p=start;p+8<=end;){let size=d.getUint32(p),head=8;const t=String.fromCharCode(...new Uint8Array(buffer,p+4,4));if(size===1){if(p+16>end)return null;size=Number(d.getBigUint64(p+8));head=16;}else if(size===0)size=end-p;if(size<head||p+size>end)return null;if(t===type)return [p+head,p+size];p+=size;}return null;}
      const moov=find(0,n,'moov');if(!moov)return NaN;const mvhd=find(...moov,'mvhd');if(!mvhd)return NaN;const [p,end]=mvhd;const v=d.getUint8(p);if(v===0&&p+20<=end)return d.getUint32(p+16)/d.getUint32(p+12);if(v===1&&p+32<=end)return Number(d.getBigUint64(p+24))/d.getUint32(p+20);return NaN;
    }
    if(mime==='video/webm'){
      function vint(p,id=false){if(p>=n)return null;const a=d.getUint8(p);let mask=128,len=1;while(len<=8&&!(a&mask)){mask>>=1;len++;}if(len>8||p+len>n)return null;let value=BigInt(id?a:a&(mask-1));for(let i=1;i<len;i++)value=(value<<8n)|BigInt(d.getUint8(p+i));return {len,value:Number(value),unknown:!id&&value===(1n<<BigInt(7*len))-1n};}
      function fields(start,end){const out=[];for(let p=start;p<end;){const id=vint(p,true);if(!id)break;const size=vint(p+id.len);if(!size)break;const at=p+id.len+size.len;const to=size.unknown?end:at+size.value;if(to>end||to<at)break;out.push({id:id.value,at,to});p=to;}return out;}
      const seg=fields(0,n).find(x=>x.id===0x18538067);if(!seg)return NaN;const info=fields(seg.at,seg.to).find(x=>x.id===0x1549A966);if(!info)return NaN;let scale=1000000,duration=NaN;for(const x of fields(info.at,info.to)){const len=x.to-x.at;if(x.id===0x2AD7B1&&len<=8){scale=0;for(let i=x.at;i<x.to;i++)scale=scale*256+d.getUint8(i);}if(x.id===0x4489&&(len===4||len===8))duration=len===4?d.getFloat32(x.at):d.getFloat64(x.at);}return duration*scale/1e9;
    }
  }catch{}return NaN;
}
const profileOf=(env,id)=>id?env.DB.prepare('SELECT * FROM profiles WHERE user_id=?').bind(id).first():Promise.resolve(null);
function clientProfile(p){return p?{handle:p.handle,display_name:p.display_name,bio:p.bio,interests:JSON.parse(p.interests),personalized:!!p.personalized,created_at:p.created_at,status:p.status,moderation_reason:p.moderation_reason,dm_policy:p.dm_policy,avatar_version:p.avatar_version||null}:null;}
async function getVideos(env,user,owner,includeModerated=false,savedBy=null,limit=200,videoId=null,videoIds=null){
 const filters=[];const args=[user?.id||'',user?.id||'',user?.id||''];
 if(!includeModerated){filters.push("v.moderation_status='published'");filters.push("p.status='active'");}
 if(FEATURES.shortsOnly)filters.push("v.format='short'");
 if(owner){filters.push('v.owner=?');args.push(owner);}
 if(videoId){filters.push('v.id=?');args.push(videoId);}
 if(videoIds){if(!videoIds.length)return [];filters.push('v.id IN ('+videoIds.map(()=>'?').join(',')+')');args.push(...videoIds);}
 if(savedBy){filters.push('EXISTS(SELECT 1 FROM saved_videos s WHERE s.video_id=v.id AND s.user_id=?)');args.push(savedBy);}
 if(user&&!includeModerated){filters.push('NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?))');args.push(user.id,user.id);}
 const query='SELECT v.*, EXISTS(SELECT 1 FROM video_polls q WHERE q.video_id=v.id) AS has_poll, (SELECT c.updated_at FROM video_covers c WHERE c.video_id=v.id) AS cover_version, EXISTS(SELECT 1 FROM video_reposts r WHERE r.video_id=v.id AND r.user_id=?) AS reposted, EXISTS(SELECT 1 FROM video_captions cc WHERE cc.video_id=v.id) AS has_captions, COALESCE(p.display_name,v.author) AS display_author,p.handle AS handle,p.avatar_version AS avatar_version,(SELECT COUNT(*) FROM likes l JOIN profiles lp ON lp.user_id=l.user_id WHERE l.video_id=v.id AND lp.status=\'active\') AS likes,(SELECT COUNT(*) FROM comments c LEFT JOIN profiles cp ON cp.user_id=c.user_id WHERE c.video_id=v.id AND c.moderation_status=\'visible\' AND cp.status=\'active\' AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM comments cr JOIN profiles rp ON rp.user_id=cr.user_id WHERE cr.id=c.parent_id AND cr.moderation_status=\'visible\' AND rp.status=\'active\'))) AS comments, EXISTS(SELECT 1 FROM likes l WHERE l.video_id=v.id AND l.user_id=?) AS liked, EXISTS(SELECT 1 FROM follows f WHERE f.creator_id=v.owner AND f.user_id=?) AS followed FROM videos v LEFT JOIN profiles p ON p.user_id=v.owner '+(filters.length?'WHERE '+filters.join(' AND ')+' ':'')+(owner&&!includeModerated?'ORDER BY v.pin_slot ASC NULLS LAST,v.created_at DESC LIMIT ':'ORDER BY v.created_at DESC LIMIT ')+Math.min(600,Math.max(1,Number(limit)||200));
 const rows=(await env.DB.prepare(query).bind(...args).all()).results;
 return rows.map(v=>{const {moderation_reason,reply_comment_id,pinned_comment_id,...rest}=v;return {...rest,author:v.display_author,hashtags:extractHashtags(v.title,v.description),...(includeModerated?{moderation_reason}:{})};});
}
async function recommendationInputs(env,user,profile){
 if(profile?.status!=='active'||!profile?.personalized)return [[],[]];const cutoff=Date.now()-30*86400000;
 const [history,dismissed,likes]=await Promise.all([
  env.DB.prepare("SELECT h.*,v.category,v.owner FROM watch_history h JOIN videos v ON v.id=h.video_id WHERE h.user_id=? AND h.dismissed=0 AND h.updated_at>=? AND v.owner<>? AND v.moderation_status='published' ORDER BY h.updated_at DESC LIMIT 250").bind(user.id,cutoff,user.id).all(),
  env.DB.prepare('SELECT h.*,v.category,v.owner FROM watch_history h JOIN videos v ON v.id=h.video_id WHERE h.user_id=? AND h.dismissed=1').bind(user.id).all(),
  env.DB.prepare("SELECT v.category,v.owner,SUM(x.weight) AS n FROM (SELECT video_id,1.0 AS weight FROM likes WHERE user_id=? UNION ALL SELECT video_id,1.5 AS weight FROM saved_videos WHERE user_id=?) x JOIN videos v ON v.id=x.video_id JOIN profiles p ON p.user_id=v.owner WHERE v.owner<>? AND v.moderation_status='published' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?)) GROUP BY v.category,v.owner").bind(user.id,user.id,user.id,user.id,user.id).all()
 ]);
 return [[...history.results,...dismissed.results],likes.results];
}
async function recommendationQuality(env,rows){
 const ids=rows.map(v=>v.id);if(!ids.length)return [];
 const marks=ids.map(()=>'?').join(',');
 const result=await env.DB.prepare("SELECT h.video_id,COUNT(DISTINCT h.user_id) AS viewers,AVG(h.completion) AS avg_completion,AVG(LEAST(h.watched_seconds,30)) AS avg_watched_seconds FROM watch_history h JOIN profiles p ON p.user_id=h.user_id JOIN videos v ON v.id=h.video_id WHERE p.status='active' AND p.personalized=1 AND h.user_id<>v.owner AND h.dismissed=0 AND h.watched_seconds>0 AND h.updated_at>=? AND h.video_id IN ("+marks+") GROUP BY h.video_id HAVING COUNT(DISTINCT h.user_id)>=5").bind(Date.now()-30*86400000,...ids).all();
 return result.results;
}
export default {async fetch(req,env){
const u=new URL(req.url),p=u.pathname,user=identity(req),method=req.method;
if(!p.startsWith('/api/')){const asset=method==='GET'?pwaAsset(p):null;if(asset)return asset;const legal=legalPage(p);if(legal)return legal;if(p==='/admin/commercial'){if(!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(COMMERCIAL_V16_HTML);}if(p==='/admin/mp-sandbox'){if(!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(MP_SANDBOX_HTML);}if(p==='/finance-lab'||p==='/admin/finance-lab'){if(!user)return j({error:'Entre na conta.'},401);if(p==='/admin/finance-lab'&&!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(FINANCE_LAB_HTML);}if(p==='/ads'||p==='/admin/ads'){if(!user)return j({error:'Entre na conta.'},401);if(p==='/admin/ads'&&!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(ADS_HTML);}if(p==='/admin/creators'){if(!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(CREATOR_PROGRAM_ADMIN_HTML);}if(p==='/admin/privacy'){if(!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);return pageResponse(PRIVACY_ADMIN_HTML);}if(p==='/admin'||p==='/admin/'){if(!isAdmin(req,env,user))return new Response('Acesso restrito ao administrador.',{status:403,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});return pageResponse(ADMIN_HTML);}return p==='/'?pageResponse(HTML,!!user):new Response('Não encontrado',{status:404});}
try{
if(['PUT','POST','DELETE','PATCH'].includes(method)&&req.headers.get('origin')&&req.headers.get('origin')!==u.origin)return j({error:'Origem não autorizada.'},403);
if(p==='/api/admin/commercial'||p.startsWith('/api/admin/commercial/'))return await v16CommercialApi(req,env,user,u);
if(p==='/api/admin/mp-sandbox'||p.startsWith('/api/admin/mp-sandbox/'))return await mpSandboxApi(req,env,user,u);
if(p==='/api/finance-lab'||p.startsWith('/api/finance-lab/')||p==='/api/admin/finance-lab'||p.startsWith('/api/admin/finance-lab/'))return await financeLabApi(req,env,user,u);
if(p==='/api/ads'||p.startsWith('/api/ads/')||p==='/api/admin/ads'||p.startsWith('/api/admin/ads/'))return await adsApi(req,env,user,u);
if(p==='/api/studio/creator-program')return await creatorProgramApi(req,env,user);
if(p.startsWith('/api/admin/creator-program'))return await creatorProgramAdmin(req,env,user,u);
if(p==='/api/v15/founder')return await v15Founder(req,env,user);
if(p==='/api/v33/opportunities'&&method==='GET')return await v33Opportunities(env,user);
if(p==='/api/v10/community'&&method==='GET')return await v10Community(env,user);
if(p==='/api/v10/achievements'&&method==='GET')return await v10CreatorAchievements(env,user);
if(p.startsWith('/api/v19/comments/'))return await v19CreatorComments(req,env,user,u);
if(p==='/api/studio/reach'&&method==='GET')return await v39Reach(env,user);
if(p==='/api/studio/analytics'&&method==='GET')return await creatorAnalytics(env,user,u);
if(p==='/api/studio/goals'&&method==='PUT')return await saveCreatorGoals(req,env,user);
if(p.startsWith('/api/admin/privacy'))return await privacyAdmin(req,env,user,u);
if(p.startsWith('/api/account/'))return await privacyApi(req,env,user,u);
if(p.startsWith('/api/admin/'))return await adminApi(req,env,user,u);
if(p.startsWith('/api/v8/'))return await v8Api(req,env,user,u);
if(p.startsWith('/api/v7/'))return await v7Api(req,env,user,u);
if(p.startsWith('/api/v6/'))return await v6Api(req,env,user,u);
if(p.startsWith('/api/social/'))return await socialApi(req,env,user,u);
if(p==='/api/reports'&&method==='POST')return await reportCreate(req,env,user);
if(p==='/api/push')return await pushApi(req,env,user);
if(p==='/api/search'&&method==='GET'){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const q=safe(u.searchParams.get('q')).slice(0,80);if(q.length<2)return j({videos:[],creators:[],hashtags:[]});
 if(!await rateAllow(env,user.id,'search',40,60))return rateDenied();
 const category=u.searchParams.get('category')||'Todos',sort=u.searchParams.get('sort')||'relevance';
 if(!['Todos',...cats].includes(category)||!['relevance','recent','views'].includes(sort))return j({error:'Filtros de busca inválidos.'},400);
 return j(await v9Search(env,user,q,category,sort));
}
if(p==='/api/v9/following'&&method==='GET')return await v9Following(env,user);
if(p==='/api/saved'&&method==='GET'){
 if(!user)return j({error:'Entre na sua conta.'},401);
 return j({videos:await getVideos(env,user,null,false,user.id)});
}
const savedMatch=p.match(/^\/api\/saved\/([a-f0-9-]+)$/);
if(savedMatch&&method==='PUT'){
 if(!user||(await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo para salvar vídeos.'},403);
 if(!await rateAllow(env,user.id,'saved',60,60))return rateDenied();
 const body=await req.json(),id=savedMatch[1];if(typeof body.saved!=='boolean')return j({error:'Estado inválido.'},400);
 if(!body.saved){await env.DB.prepare('DELETE FROM saved_videos WHERE user_id=? AND video_id=?').bind(user.id,id).run();return j({saved:false});}
 const video=await getReviewVideo(env,id);if(!activeVideo(video)||(FEATURES.shortsOnly&&video.format!=='short')||await isBlocked(env,user.id,video.owner))return j({error:'Vídeo não encontrado.'},404);
 const existing=await env.DB.prepare('SELECT 1 FROM saved_videos WHERE user_id=? AND video_id=?').bind(user.id,id).first();
 if(!existing){
 const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM saved_videos WHERE user_id=?').bind(user.id).first();if(count.n>=200)return j({error:'Limite de 200 vídeos salvos nesta beta.'},409);
 await env.DB.prepare('INSERT INTO saved_videos(user_id,video_id,saved_at) VALUES(?,?,?) ON CONFLICT(user_id,video_id) DO NOTHING').bind(user.id,id,Date.now()).run();
 }
 return j({saved:true});
}
if(p==='/api/me'&&method==='GET'){const profile=await profileOf(env,user?.id);return j({user,profile:clientProfile(profile),admin:isAdmin(req,env,user)});}
if(p==='/api/videos'&&method==='GET'){const profile=await profileOf(env,user?.id),rows=await v9FeedRows(env,user,profile);const [[history,likes],trending,myVideos,quality]=await Promise.all([recommendationInputs(env,user,profile),trendingFor(env,rows),user?getVideos(env,user,user.id,true):[],recommendationQuality(env,rows)]);const now=Date.now(),ranked=rankVideos(rows,profile,history,likes,now,quality,trending);return j({videos:rows,recommended:ranked.map(v=>v.id),discovery:discoverLowReach(ranked,user?.id,now).map(v=>v.id),trending,hashtags:hashtagIndex(rows,trending),my_videos:myVideos});}
if(p==='/api/profile'&&method==='PUT'){
 if(!user)return j({error:'Entre na sua conta.'},401);
 if((await profileOf(env,user.id))?.status==='suspended')return j({error:'Sua conta está suspensa.'},403);
 const body=await req.json(),handle=safe(body.handle).toLowerCase(),name=safe(body.display_name),bio=safe(body.bio);
 if(!/^[a-z0-9_.]{3,24}$/.test(handle)||['admin','vertice','yourclips','suporte','support','moderador','oficial'].includes(handle))return j({error:'Use um nome de usuário disponível com 3 a 24 caracteres (letras, números, ponto ou sublinhado).'},400);
 if(name.length<2||name.length>50||bio.length>160)return j({error:'Nome de 2 a 50 caracteres e bio de até 160.'},400);
 const interests=Array.isArray(body.interests)?[...new Set(body.interests.filter(x=>cats.includes(x)))].slice(0,8):[];
 const personalized=body.personalized===true?1:0;
 const clash=await env.DB.prepare('SELECT user_id FROM profiles WHERE handle=? COLLATE NOCASE').bind(handle).first();if(clash&&clash.user_id!==user.id)return j({error:'Este nome de usuário já está em uso.'},409);
 try{await env.DB.prepare('INSERT INTO profiles(user_id,handle,display_name,bio,interests,personalized,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET handle=excluded.handle,display_name=excluded.display_name,bio=excluded.bio,interests=excluded.interests,personalized=excluded.personalized').bind(user.id,handle,name,bio,JSON.stringify(interests),personalized,Date.now()).run();}catch(e){if(String(e).includes('UNIQUE'))return j({error:'Este nome de usuário já está em uso.'},409);throw e;}
 if(!personalized)await env.DB.prepare('DELETE FROM watch_history WHERE user_id=?').bind(user.id).run();
 return j({profile:clientProfile(await profileOf(env,user.id))});
}
if(p==='/api/history'&&method==='DELETE'){if(!user)return j({error:'Entre na sua conta.'},401);await env.DB.prepare('DELETE FROM watch_history WHERE user_id=?').bind(user.id).run();return j({ok:true});}
const creatorFollow=p.match(/^\/api\/creators\/([a-z0-9_.]{3,24})\/follow$/);
if(creatorFollow&&method==='PUT'){
 if(!user||(await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo para seguir.'},403);
 const target=await env.DB.prepare('SELECT user_id,status FROM profiles WHERE handle=? COLLATE NOCASE').bind(creatorFollow[1]).first();
 if(target?.status!=='active'||await isBlocked(env,user.id,target.user_id))return j({error:'Perfil não encontrado.'},404);
 if(target.user_id===user.id)return j({error:'Este é seu próprio perfil.'},400);
 const data=await req.json();if(typeof data.followed!=='boolean')return j({error:'Estado inválido.'},400);
 if(!await rateAllow(env,user.id,'follow',25,60))return rateDenied();
 if(data.followed){const result=await env.DB.prepare('INSERT OR IGNORE INTO follows VALUES(?,?)').bind(user.id,target.user_id).run();if(Number(result.meta?.changes??result.changes??0)>0)await notifySocial(env,target.user_id,user.id,'follow',user.id,'follow:'+user.id);}
 else await env.DB.prepare('DELETE FROM follows WHERE user_id=? AND creator_id=?').bind(user.id,target.user_id).run();
 return j({followed:data.followed,followers:(await env.DB.prepare("SELECT COUNT(*) AS n FROM follows f JOIN profiles p ON p.user_id=f.user_id WHERE f.creator_id=? AND p.status='active'").bind(target.user_id).first()).n});
}
if(p.startsWith('/api/creators/')&&method==='GET'){
 const handle=decodeURIComponent(p.slice('/api/creators/'.length));if(!/^[a-z0-9_.]{3,24}$/.test(handle))return j({error:'Perfil não encontrado'},404);
 const profile=await env.DB.prepare('SELECT * FROM profiles WHERE handle=? COLLATE NOCASE').bind(handle).first();if(!profile||profile.status!=='active'||await isBlocked(env,user?.id,profile.user_id))return j({error:'Perfil não encontrado'},404);
 const [videos,followers]=await Promise.all([getVideos(env,user,profile.user_id),env.DB.prepare('SELECT COUNT(*) AS n FROM follows f JOIN profiles p ON p.user_id=f.user_id WHERE f.creator_id=? AND p.status=\'active\'').bind(profile.user_id).first()]);
 const [followed,stats]=await Promise.all([user?env.DB.prepare('SELECT 1 FROM follows WHERE user_id=? AND creator_id=?').bind(user.id,profile.user_id).first():null,env.DB.prepare("SELECT COUNT(*) AS count,COALESCE(SUM(views),0) AS views FROM videos WHERE owner=? AND moderation_status='published' AND format='short'").bind(profile.user_id).first()]);
 return j({profile:{handle:profile.handle,display_name:profile.display_name,bio:profile.bio,avatar_version:profile.avatar_version||null},videos,followers:followers.n,followed:!!followed,stats});
}
const match=p.match(/^\/api\/videos\/([a-f0-9-]+)(?:\/(media|like|comments|view|playback|follow|watch|dismiss|poll))?$/);
if(match&&!match[2]&&method==='GET'){if(!user)return j({error:'Entre na sua conta.'},401);const [video]=await getVideos(env,user,null,false,null,1,match[1]);return video?j({video}):j({error:'Vídeo não encontrado.'},404);}
if(match&&match[2]==='media'&&['GET','HEAD'].includes(method)){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const video=await getReviewVideo(env,match[1]);if(!activeVideo(video)||(FEATURES.shortsOnly&&video.format!=='short')||await isBlocked(env,user?.id,video.owner))return j({error:'Vídeo não encontrado'},404);return await serveVideo(req,env,match[1],video);
}
if(!user)return j({error:'Entre na sua conta para continuar.'},401);
if(method!=='GET'&&method!=='DELETE'&&(await profileOf(env,user.id))?.status==='suspended')return j({error:'Sua conta está suspensa.'},403);
if(p.startsWith('/api/v13/upload-status/')&&method==='GET')return await v13UploadStatus(env,user,p.slice('/api/v13/upload-status/'.length));
if(p==='/api/upload'&&method==='PUT'){
const requestId=u.searchParams.get('request_id');if(requestId!==null&&!v13UploadId(requestId))return j({error:'Identificador de envio inválido.'},400);
if(requestId){const receipt=await v13FindReceipt(env,user.id,requestId);if(receipt)return v13ReceiptResponse(receipt);}
if(!await rateAllow(env,user.id,'upload',12,3600))return rateDenied();
const mime=req.headers.get('content-type')?.split(';')[0];if(!['video/mp4','video/webm','video/quicktime'].includes(mime))return j({error:'Use vídeo MP4, WebM ou MOV.'},400);
const size=Number(req.headers.get('content-length')||u.searchParams.get('size'));if(!Number.isSafeInteger(size)||size<=0||size>40*1024*1024)return j({error:'Limite de 40 MB por vídeo nesta versão.'},400);
const profile=await profileOf(env,user.id);if(!profile)return j({error:'Crie seu perfil antes de publicar.'},403);
const title=safe(u.searchParams.get('title')).slice(0,120),description=safe(u.searchParams.get('description')).slice(0,1500),category=safe(u.searchParams.get('category')),format=u.searchParams.get('format');if(!title||!cats.includes(category)||!['short','long'].includes(format))return j({error:'Preencha título, categoria e formato.'},400);
if(FEATURES.shortsOnly&&format!=='short')return j({error:'Vídeos longos ainda não estão disponíveis.'},400);
let scheduled=null,reply=null;try{scheduled=scheduleV6(u.searchParams.get('schedule'))}catch(e){return j({error:e.message},400)}
const replyId=u.searchParams.get('reply');if(replyId){if(!uuidV6(replyId))return j({error:'Comentário inválido.'},400);reply=await env.DB.prepare("SELECT c.id,c.user_id FROM comments c JOIN videos v ON v.id=c.video_id JOIN profiles p ON p.user_id=c.user_id WHERE c.id=? AND c.parent_id IS NULL AND c.moderation_status='visible' AND p.status='active' AND v.owner=? AND v.moderation_status='published'").bind(replyId,user.id).first();if(!reply||await isBlocked(env,user.id,reply.user_id))return j({error:'Comentário indisponível.'},404);}
const bytes=await req.arrayBuffer();if(bytes.byteLength!==size||bytes.byteLength>40*1024*1024)return j({error:'Tamanho do arquivo inválido.'},400);
let duration=NaN;if(format==='short'){duration=videoDuration(bytes,mime);if(!Number.isFinite(duration)||duration<=0)return j({error:'Não foi possível validar a duração. Exporte o vídeo em MP4 ou WebM com duração definida.'},400);if(duration>FEATURES.maxShortSeconds+0.01)return j({error:'O vídeo curto deve ter no máximo '+FEATURES.maxShortSeconds/60+' minutos.'},400);}
if(env.V14_MEDIA_VALIDATE){const checked=await env.V14_MEDIA_VALIDATE(bytes,mime,FEATURES.maxShortSeconds);if(!checked.ok)return j({error:checked.error},checked.status);duration=checked.duration;}
const id=crypto.randomUUID();try{await env.BUCKET.put('videos/'+id,bytes,{owner:user.id,httpMetadata:{contentType:mime}})}catch(e){if(e?.code==='BETA_STORAGE_LIMIT')return j({error:'Limite de armazenamento da beta atingido.'},429);throw e}const statement=env.DB.prepare('INSERT INTO videos(id,owner,author,title,description,category,format,mime,bytes,created_at,cover_seconds,moderation_status,scheduled_at,reply_comment_id,duration_seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,user.id,profile.display_name,title,description,category,format,mime,size,Date.now(),coverAt(u.searchParams.get('cover'),duration),scheduled?'scheduled':'published',scheduled,reply?.id||null,Number.isFinite(duration)?duration:null);const uploadResult=await v13CommitUpload(env,{owner:user.id,requestId,id,statement,scheduled});if(uploadResult.status===201&&reply&&!scheduled){try{await notifySocial(env,reply.user_id,user.id,'video_reply',id,'video-reply:'+id)}catch(e){console.error('Video reply notice failed',e.name);}}return uploadResult;}
if(match){
const [,id,action]=match;const video=await getReviewVideo(env,id);if(video&&await isBlocked(env,user.id,video.owner))return j({error:'Vídeo não encontrado'},404);if(!video||((!activeVideo(video)||(FEATURES.shortsOnly&&video.format!=='short'))&&!(method==='DELETE'&&!action&&video.owner===user.id)))return j({error:'Vídeo não encontrado'},404);
if(action==='poll')return await v38Poll(req,env,user,id,video);
if(method==='POST'&&['watch','dismiss','view','playback','like','follow','comments'].includes(action)&&(await profileOf(env,user.id))?.status!=='active')return j({error:'Crie seu perfil para interagir.'},403);
if((action==='watch'||action==='dismiss')&&method==='POST'){
 const profile=await profileOf(env,user.id);if(!profile?.personalized)return j({ok:true,recorded:false});
 const data=action==='watch'?await req.json():{};let duration=Number(data.duration);const seconds=Number(data.seconds);
 const trustedDuration=Number(video.duration_seconds);if(action==='watch'&&Number.isFinite(trustedDuration)&&trustedDuration>0){if(!Number.isFinite(duration)||Math.abs(duration-trustedDuration)>Math.max(2,trustedDuration*.05))return j({error:'Duração não confere com o vídeo.'},400);duration=trustedDuration;}
 if(action==='watch'&&(!Number.isFinite(seconds)||!Number.isFinite(duration)||duration<=0||duration>FEATURES.maxShortSeconds+1||seconds<0))return j({error:'Dados de reprodução inválidos.'},400);
 const completion=action==='watch'?Math.min(1,seconds/duration):0;
 if(action==='watch'&&seconds<.75&&completion<.8)return j({ok:true,recorded:false});
 if(!await rateAllow(env,user.id,action,action==='watch'?90:30,60))return rateDenied();
 await env.DB.prepare('INSERT INTO watch_history(user_id,video_id,watched_seconds,completion,dismissed,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,video_id) DO UPDATE SET watched_seconds=MAX(watch_history.watched_seconds,excluded.watched_seconds),completion=MAX(watch_history.completion,excluded.completion),dismissed=MAX(watch_history.dismissed,excluded.dismissed),updated_at=excluded.updated_at').bind(user.id,id,action==='watch'?Math.min(duration,seconds):0,completion,action==='dismiss'?1:0,Date.now()).run();
 return j({ok:true,recorded:true});
}
if(action==='playback'&&method==='POST'){
 if(video.owner===user.id)return j({token:null});
 if(!await rateAllow(env,user.id,'playback',60,60))return rateDenied();
 const token=crypto.randomUUID(),now=Date.now();
 await env.DB.prepare('DELETE FROM playback_sessions WHERE issued_at<?').bind(now-10*60000).run();
 await env.DB.prepare('INSERT INTO playback_sessions(viewer_id,video_id,token,issued_at) VALUES(?,?,?,?) ON CONFLICT(viewer_id,video_id) DO UPDATE SET token=excluded.token,issued_at=excluded.issued_at').bind(user.id,id,token,now).run();
 return j({token,min_wait_ms:1600});
}
if(action==='view'&&method==='POST'){
 if(!await rateAllow(env,user.id,'view',90,60))return rateDenied();if(video.owner===user.id)return j({ok:true,recorded:false});
 const data=await req.json().catch(()=>null),token=data?.token;
 if(typeof token!=='string'||!/^[a-f0-9-]{36}$/.test(token))return j({error:'Sessão de reprodução necessária.'},400);
 const now=Date.now(),result=await env.DB.prepare('DELETE FROM playback_sessions WHERE viewer_id=? AND video_id=? AND token=? AND issued_at<=? AND issued_at>=?').bind(user.id,id,token,now-1600,now-10*60000).run();
 if(!Number(result.meta?.changes??result.changes??0))return j({ok:true,recorded:false});
 if(!await rateAllow(env,user.id,'view_day',600,86400))return j({ok:true,recorded:false,limited:true});
 return j({ok:true,recorded:await viewOnce(env,user.id,id)});
}
if(action==='like'&&method==='POST'){if(!await rateAllow(env,user.id,'like',60,60))return rateDenied();const old=await env.DB.prepare('SELECT 1 FROM likes WHERE video_id=? AND user_id=?').bind(id,user.id).first();await (old?env.DB.prepare('DELETE FROM likes WHERE video_id=? AND user_id=?'):env.DB.prepare('INSERT OR IGNORE INTO likes VALUES(?,?)')).bind(id,user.id).run();if(!old)await notifySocial(env,video.owner,user.id,'like',id,'like:'+user.id+':'+id);return j({liked:!old});}
if(action==='follow'&&method==='POST'){if(!await rateAllow(env,user.id,'follow',25,60))return rateDenied();if(video.owner===user.id)return j({error:'Este é seu próprio canal.'},400);const old=await env.DB.prepare('SELECT 1 FROM follows WHERE user_id=? AND creator_id=?').bind(user.id,video.owner).first();await (old?env.DB.prepare('DELETE FROM follows WHERE user_id=? AND creator_id=?'):env.DB.prepare('INSERT OR IGNORE INTO follows VALUES(?,?)')).bind(user.id,video.owner).run();if(!old)await notifySocial(env,video.owner,user.id,'follow',user.id,'follow:'+user.id);return j({followed:!old});}
if(action==='comments'&&method==='GET'){
 const rows=await env.DB.prepare("SELECT c.id,c.parent_id,COALESCE(p.display_name,c.author) AS author,p.handle,c.body,c.created_at FROM comments c JOIN profiles p ON p.user_id=c.user_id WHERE c.video_id=? AND c.moderation_status='visible' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=c.user_id) OR (b.blocker_id=c.user_id AND b.blocked_id=?)) AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM comments root JOIN profiles rp ON rp.user_id=root.user_id WHERE root.id=c.parent_id AND root.video_id=c.video_id AND root.parent_id IS NULL AND root.moderation_status='visible' AND rp.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=root.user_id) OR (b.blocker_id=root.user_id AND b.blocked_id=?)))) ORDER BY CASE WHEN c.id=? THEN 0 ELSE 1 END,c.created_at DESC,c.id LIMIT 200").bind(id,user.id,user.id,user.id,user.id,video.pinned_comment_id||'').all();
 const roots=new Set(rows.results.filter(c=>!c.parent_id).map(c=>c.id));const links=await env.DB.prepare("SELECT r.id,r.reply_comment_id FROM videos r JOIN comments c ON c.id=r.reply_comment_id JOIN profiles rp ON rp.user_id=r.owner WHERE c.video_id=? AND r.owner=? AND r.moderation_status='published' AND r.format='short' AND rp.status='active' ORDER BY r.created_at DESC LIMIT 100").bind(id,video.owner).all();const by=new Map();for(const x of links.results)if(!by.has(x.reply_comment_id))by.set(x.reply_comment_id,x.id);return j({comments:rows.results.filter(c=>!c.parent_id||roots.has(c.parent_id)).map(c=>({...c,video_reply:by.get(c.id)||null,pinned:c.id===video.pinned_comment_id})),comments_open:video.comments_open!==0});
}
if(action==='comments'&&method==='POST'){
 if(video.comments_open===0)return j({error:'O criador desativou novos comentários.'},403);
 if(!await rateAllow(env,user.id,'comment',12,60))return rateDenied();
 const data=await req.json(),body=safe(data.body).slice(0,500);if(!body)return j({error:'Escreva um comentário.'},400);
 let parent=null;
 if(data.parent_id!=null){if(typeof data.parent_id!=='string'||!/^[a-f0-9-]{36}$/.test(data.parent_id))return j({error:'Resposta inválida.'},400);
 parent=await env.DB.prepare("SELECT c.id,c.user_id FROM comments c JOIN profiles p ON p.user_id=c.user_id WHERE c.id=? AND c.video_id=? AND c.parent_id IS NULL AND c.moderation_status='visible' AND p.status='active'").bind(data.parent_id,id).first();
 if(!parent||await isBlocked(env,user.id,parent.user_id))return j({error:'Comentário indisponível.'},404);}
 const commentId=crypto.randomUUID();
 const fingerprint=await v42CommentFingerprint(body),now=Date.now();if(!fingerprint)return j({error:'Escreva um comentário válido.'},400);
 const inserted=await env.DB.prepare('INSERT INTO comments(id,video_id,user_id,author,body,created_at,parent_id,spam_fingerprint,spam_window) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,video_id,spam_fingerprint,spam_window) DO NOTHING').bind(commentId,id,user.id,(await profileOf(env,user.id))?.display_name||user.name,body,now,parent?.id||null,fingerprint,Math.floor(now/300000)).run();
 if(!Number(inserted.meta?.changes??inserted.changes??0))return j({error:'Comentário repetido. Aguarde antes de publicar novamente.'},409);
 await notifySocial(env,video.owner,user.id,parent?.user_id===video.owner?'reply':'comment',id,commentId);
 if(parent&&parent.user_id!==video.owner)await notifySocial(env,parent.user_id,user.id,'reply',id,'reply:'+commentId);
 try{await v19NotifyMentions(env,body,user.id,video.owner,id,commentId,[video.owner,parent?.user_id]);}catch(e){console.error('Mention notice failed',e.name);}
 return j({ok:true,id:commentId});
}
if(!action&&method==='DELETE'){if(video.owner!==user.id)return j({error:'Sem permissão'},403);await env.DB.batch([env.DB.prepare('DELETE FROM saved_videos WHERE video_id=?').bind(id),env.DB.prepare('DELETE FROM playback_sessions WHERE video_id=?').bind(id),env.DB.prepare('INSERT INTO upload_reservations(object_key,owner,bytes,created_at) VALUES(?,?,?,?) ON CONFLICT(object_key) DO NOTHING').bind('videos/'+id,user.id,video.bytes,Date.now()),env.DB.prepare('DELETE FROM video_view_windows WHERE video_id=?').bind(id),env.DB.prepare('DELETE FROM watch_history WHERE video_id=?').bind(id),env.DB.prepare('DELETE FROM likes WHERE video_id=?').bind(id),env.DB.prepare('DELETE FROM comments WHERE video_id=?').bind(id),env.DB.prepare('DELETE FROM videos WHERE id=?').bind(id)]);try{await env.BUCKET.delete('videos/'+id);await env.DB.prepare('DELETE FROM upload_reservations WHERE object_key=?').bind('videos/'+id).run();return j({ok:true});}catch(e){console.error('Video storage cleanup pending',id);return j({ok:true,cleanup_pending:true});}}
}
return j({error:'Rota não encontrada'},404);
}catch(e){console.error(e);return j({error:'Não foi possível concluir. Tente novamente.'},500);}
}};

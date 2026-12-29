// Community recognition derived from existing public content and aggregate counts; no new viewer tracking.
const V10_CHALLENGES=[
 {tag:'curiosidadeem60',title:'Uma curiosidade em 60 segundos',body:'Explique um fato curioso em um minuto.'},
 {tag:'minhahistoria',title:'Uma história que vale contar',body:'Conte algo que aprendeu ou viveu.'},
 {tag:'aprendinumminuto',title:'Aprendi em um minuto',body:'Ensine uma coisa útil de forma simples.'},
 {tag:'olhardiferente',title:'Um olhar diferente',body:'Mostre algo cotidiano de um jeito novo.'}
];
function v10Week(now=Date.now()){
 const day=86400000,week=7*day,index=Math.floor((now+3*day)/week),start=index*week-3*day;
 return {start,end:start+week,startDay:new Date(start).toISOString().slice(0,10),endDay:new Date(start+6*day).toISOString().slice(0,10),challenge:V10_CHALLENGES[((index%V10_CHALLENGES.length)+V10_CHALLENGES.length)%V10_CHALLENGES.length]};
}
const V10_BADGES=[
 ['first','Primeiro vídeo','Publique 1 vídeo curto.', 'videos',1],
 ['five','Criador em ação','Publique 5 vídeos curtos.','videos',5],
 ['ten','Coleção crescente','Publique 10 vídeos curtos.','videos',10],
 ['audience','Primeira comunidade','Alcance 25 seguidores ativos.','followers',25],
 ['hundred_followers','Comunidade de 100','Alcance 100 seguidores ativos.','followers',100],
 ['reach','100 visualizações','Alcance 100 visualizações registradas.','views',100],
 ['thousand','1.000 visualizações','Alcance 1.000 visualizações registradas.','views',1000],
 ['twenty','Biblioteca de 20','Publique 20 vídeos curtos.','videos',20],
 ['fivehundred','Comunidade de 500','Alcance 500 seguidores ativos.','followers',500],
 ['tenthousand','10.000 visualizações','Alcance 10.000 visualizações registradas.','views',10000]
];
function v10Achievements(counts,active=true){
 return V10_BADGES.map(([id,title,description,key,target])=>{const current=active?Math.max(0,Number(counts[key])||0):0;return {id,title,description,current,target,unlocked:active&&current>=target};});
}
// Private levels from current actual milestones, not money, reach promises or permanent awards.
const V26_LEVELS=[{at:0,name:'Iniciante'},{at:1,name:'Explorador'},{at:3,name:'Criador'},{at:5,name:'Autor em evolução'},{at:8,name:'Criador consistente'},{at:10,name:'Criador destaque'}];
function v26Level(items,active){
 const completed=active?items.filter(x=>x.unlocked).length:0,total=items.length;
 const index=V26_LEVELS.reduce((n,l,i)=>completed>=l.at?i:n,0),level=V26_LEVELS[index],next=V26_LEVELS[index+1]||null;
 return {active:!!active,number:active?index+1:null,name:active?level.name:'Perfil indisponível',completed,total,next:active&&next?{name:next.name,remaining:next.at-completed,target:next.at}:null};
}
const V10_VISIBLE="v.moderation_status='published' AND v.format='short' AND p.status='active'";
const V10_BLOCK="NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?))";
function v10Ranking(rows){
 // Ties share the same position; only eligible real counts, no invented entries.
 let previous=null,rank=0;return rows.filter(r=>Number(r.views)>=3).map((r,i)=>{const views=Number(r.views);if(views!==previous)rank=i+1;previous=views;return {rank,handle:r.handle,display_name:r.display_name,avatar_version:r.avatar_version,views};});
}
function v10ChallengeMatches(rows,tag){return rows.filter(r=>extractHashtags(r.title,r.description).includes(tag));}
async function v10Community(env,user,now=Date.now()){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const week=v10Week(now),tag=week.challenge.tag,viewer=user.id,trackingStart=FEATURES.analyticsFrom,searchTag='#'+tag;
 const [ranking,candidates,own]=await Promise.all([
  env.DB.prepare("SELECT p.handle,p.display_name,p.avatar_version,SUM(d.views) AS views FROM video_daily_views d JOIN videos v ON v.id=d.video_id JOIN profiles p ON p.user_id=v.owner WHERE "+V10_VISIBLE+" AND "+V10_BLOCK+" AND d.day BETWEEN ? AND ? GROUP BY p.user_id,p.handle,p.display_name,p.avatar_version HAVING SUM(d.views)>=3 ORDER BY views DESC,p.handle LIMIT 20").bind(viewer,viewer,week.startDay,new Date(now).toISOString().slice(0,10)).all(),
  env.DB.prepare("SELECT v.id,v.owner,v.title,v.description FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE "+V10_VISIBLE+" AND "+V10_BLOCK+" AND v.created_at>=? AND v.created_at<=? AND POSITION(? IN lower(concat_ws(' ',v.title,v.description)))>0 ORDER BY v.created_at DESC,v.id LIMIT 201").bind(viewer,viewer,week.start,now,searchTag).all(),
  env.DB.prepare("SELECT v.id,v.title,v.description FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE "+V10_VISIBLE+" AND v.owner=? AND v.created_at>=? AND v.created_at<=? AND POSITION(? IN lower(concat_ws(' ',v.title,v.description)))>0 ORDER BY v.created_at DESC LIMIT 201").bind(viewer,week.start,now,searchTag).all()
 ]);
 const matched=v10ChallengeMatches(candidates.results.slice(0,200),tag),ids=matched.slice(0,60).map(r=>r.id);
 const videos=ids.length?await getVideos(env,user,null,false,null,60,null,ids):[];
 return j({week:{start:week.start,end:week.end,startDay:week.startDay,endDay:week.endDay,trackingStart},ranking:v10Ranking(ranking.results),challenge:{...week.challenge,video_count:matched.length,creator_count:new Set(matched.map(v=>v.owner)).size,limited:candidates.results.length>200,own_count:v10ChallengeMatches(own.results.slice(0,200),tag).length,own_limited:own.results.length>200,videos}});
}
async function v10CreatorAchievements(env,user){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const [p,v,f]=await Promise.all([
  profileOf(env,user.id),
  env.DB.prepare("SELECT COUNT(*) AS videos,COALESCE(SUM(v.views),0) AS views FROM videos v WHERE v.owner=? AND v.format='short' AND v.moderation_status='published'").bind(user.id).first(),
  env.DB.prepare("SELECT COUNT(*) AS followers FROM follows f JOIN profiles p ON p.user_id=f.user_id WHERE f.creator_id=? AND p.status='active' AND f.user_id<>f.creator_id").bind(user.id).first()
 ]);
 const active=p?.status==='active',items=v10Achievements({...v,...f},active);return j({active,items,level:v26Level(items,active),rewards_enabled:false});
}

function v33TopicIdeas(categories,rows){
 const counts=new Map(rows.map(r=>[r.category,Math.max(0,Number(r.n)||0)]));
 return categories.map(category=>({category,count:counts.get(category)||0})).sort((a,b)=>a.count-b.count||a.category.localeCompare(b.category,'pt-BR')).slice(0,4);
}
async function v33Opportunities(env,user,now=Date.now()){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const start=now-7*86400000;
 const rows=await env.DB.prepare("SELECT v.category,COUNT(*) AS n FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE "+V10_VISIBLE+" AND "+V10_BLOCK+" AND v.created_at>=? AND v.created_at<=? GROUP BY v.category").bind(user.id,user.id,start,now).all();
 const week=v10Week(now);
 return j({topics:v33TopicIdeas(cats,rows.results),challenge:week.challenge,from:start,to:now,scope:'Vídeos curtos publicados e visíveis a você nos últimos sete dias. Volume de oferta, não demanda, tendência ou promessa de alcance.'});
}

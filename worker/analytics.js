// Compare equal-length completed UTC windows. Never treat untracked days as zero.
function v18CompareWindows(now,days,viewRows,followRows,viewSince,followSince){
 const day=86400000,today=Math.floor(now/day)*day,date=t=>new Date(t).toISOString().slice(0,10);
 const views=new Map(viewRows.map(r=>[r.day,Number(r.views)||0])),follows=new Map(followRows.map(r=>[r.day,r]));
 const window=(offset)=>{
  const start=today-(offset+days)*day,end=today-(offset+1)*day;
  let viewDays=0,followDays=0,viewTotal=0,gained=0,lost=0;
  for(let t=start;t<=end;t+=day){
   const d=date(t);
   // The first tracking date can be partial, so exclude it from completed-day comparison.
   if(d>viewSince){viewDays++;viewTotal+=views.get(d)||0;}
   if(d>followSince){followDays++;const r=follows.get(d);gained+=Number(r?.gained)||0;lost+=Number(r?.lost)||0;}
  }
  return {start:date(start),end:date(end),view_days:viewDays,follow_days:followDays,views:viewDays?viewTotal:null,gained:followDays?gained:null,lost:followDays?lost:null,net:followDays?gained-lost:null};
 };
 const current=window(0),previous=window(days),viewsComparable=current.view_days===days&&previous.view_days===days,followComparable=current.follow_days===days&&previous.follow_days===days;
 return {days,current,previous,views_comparable:viewsComparable,followers_comparable:followComparable,views_delta:viewsComparable?current.views-previous.views:null,views_delta_pct:viewsComparable&&previous.views>0?100*(current.views-previous.views)/previous.views:null,followers_net_delta:followComparable?current.net-previous.net:null};
}
// Owner-only aggregate data. Never return viewer identities or individual watch history.
async function creatorAnalytics(env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const days=Number(u.searchParams.get('days')||28);
 if(![7,28].includes(days))return j({error:'Escolha 7 ou 28 dias.'},400);
 const now=Date.now(),day=86400000,end=new Date(now).toISOString().slice(0,10),start=new Date(Math.floor(now/day)*day-(days-1)*day).toISOString().slice(0,10);
 const owner=user.id,compareStart=new Date(Math.floor(now/day)*day-2*days*day).toISOString().slice(0,10);
 const cutoff=Math.max(Math.floor(now/day)*day-(days-1)*day,Date.parse(FEATURES.analyticsFrom));
 const [summary,series,rows,followers,retention,growth,videoRetention,goals,publications]=await Promise.all([
  env.DB.prepare("SELECT COUNT(*) AS videos,COALESCE(SUM(v.views),0) AS views,COALESCE(SUM((SELECT COUNT(*) FROM likes l JOIN profiles lp ON lp.user_id=l.user_id WHERE l.video_id=v.id AND lp.status='active')),0) AS likes,COALESCE(SUM((SELECT COUNT(*) FROM comments c JOIN profiles cp ON cp.user_id=c.user_id WHERE c.video_id=v.id AND c.moderation_status='visible' AND cp.status='active' AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM comments cr JOIN profiles rp ON rp.user_id=cr.user_id WHERE cr.id=c.parent_id AND cr.moderation_status='visible' AND rp.status='active')))),0) AS comments FROM videos v WHERE v.owner=? AND v.format='short'").bind(owner).first(),
  env.DB.prepare("SELECT d.day,SUM(d.views) AS views FROM video_daily_views d JOIN videos v ON d.video_id=v.id WHERE v.owner=? AND v.format='short' AND d.day BETWEEN ? AND ? GROUP BY d.day ORDER BY d.day").bind(owner,compareStart,end).all(),
  env.DB.prepare("SELECT v.id,v.title,v.category,v.views,v.moderation_status,v.created_at,(SELECT COUNT(*) FROM video_reposts r JOIN profiles rp ON rp.user_id=r.user_id WHERE r.video_id=v.id AND rp.status='active') AS reposts,(SELECT COUNT(*) FROM saved_videos s JOIN profiles sp ON sp.user_id=s.user_id WHERE s.video_id=v.id AND sp.status='active') AS saves,(SELECT COUNT(*) FROM likes l JOIN profiles lp ON lp.user_id=l.user_id WHERE l.video_id=v.id AND lp.status='active') AS likes,(SELECT COUNT(*) FROM comments c JOIN profiles cp ON cp.user_id=c.user_id WHERE c.video_id=v.id AND c.moderation_status='visible' AND cp.status='active' AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM comments cr JOIN profiles rp ON rp.user_id=cr.user_id WHERE cr.id=c.parent_id AND cr.moderation_status='visible' AND rp.status='active'))) AS comments,COALESCE((SELECT SUM(d.views) FROM video_daily_views d WHERE d.video_id=v.id AND d.day BETWEEN ? AND ?),0) AS period_views FROM videos v WHERE v.owner=? AND v.format='short' ORDER BY period_views DESC,v.views DESC,v.created_at DESC LIMIT 200").bind(start,end,owner).all(),
  env.DB.prepare("SELECT COUNT(*) AS n FROM follows f JOIN profiles p ON p.user_id=f.user_id WHERE f.creator_id=? AND p.status='active'").bind(owner).first(),
  env.DB.prepare("SELECT COUNT(*) AS samples,COUNT(DISTINCT h.user_id) AS viewers,AVG(h.watched_seconds) AS avg_seconds,AVG(h.completion) AS avg_completion,"+V9_FUNNEL_SQL+" FROM watch_history h JOIN videos v ON v.id=h.video_id JOIN profiles p ON p.user_id=h.user_id WHERE v.owner=? AND v.format='short' AND p.personalized=1 AND p.status='active' AND h.user_id<>v.owner AND h.watched_seconds>0 AND h.updated_at>=?") .bind(owner,cutoff).first(),
  env.DB.prepare('SELECT day,gained,lost FROM creator_follow_daily WHERE creator_id=? AND day BETWEEN ? AND ? ORDER BY day').bind(owner,compareStart,end).all(),
  env.DB.prepare("SELECT h.video_id,AVG(h.completion) AS avg_completion,AVG(h.watched_seconds) AS avg_seconds,COUNT(*) AS samples,COUNT(DISTINCT h.user_id) AS viewers,"+V9_FUNNEL_SQL+" FROM watch_history h JOIN videos v ON v.id=h.video_id JOIN profiles p ON p.user_id=h.user_id WHERE v.owner=? AND v.format='short' AND p.personalized=1 AND p.status='active' AND h.user_id<>v.owner AND h.watched_seconds>0 AND h.updated_at>=? GROUP BY h.video_id HAVING COUNT(DISTINCT h.user_id)>=5").bind(owner,cutoff).all(),
  env.DB.prepare('SELECT views_target,followers_target,publications_target FROM creator_goals WHERE user_id=? AND days=?').bind(owner,days).first(),
  env.DB.prepare("SELECT COUNT(*) AS n FROM videos WHERE owner=? AND format='short' AND moderation_status='published' AND created_at>=? AND created_at<=?").bind(owner,Math.floor(now/day)*day-(days-1)*day,now).first()
 ]);
 const daily=Array.from({length:days},(_,i)=>{const date=new Date(Math.floor(now/day)*day-(days-1-i)*day).toISOString().slice(0,10);return {date,views:date<FEATURES.analyticsFrom?null:Number(series.results.find(x=>x.day===date)?.views||0)}});
 const followDaily=daily.map(x=>{const r=growth.results.find(g=>g.day===x.date);return {date:x.date,gained:x.date<FEATURES.followAnalyticsFrom?null:Number(r?.gained||0),lost:x.date<FEATURES.followAnalyticsFrom?null:Number(r?.lost||0)}});
 const gained=followDaily.reduce((n,x)=>n+(x.gained||0),0),lost=followDaily.reduce((n,x)=>n+(x.lost||0),0);
 const engagement=(views,likes,comments)=>Number(views)>0?100*(Number(likes)+Number(comments))/Number(views):null;
 const perVideo=new Map(videoRetention.results.map(x=>[x.video_id,{avg_completion:x.avg_completion,avg_seconds:x.avg_seconds,samples:x.samples,funnel:v9Funnel(x)}]));
 return j({days,start,end,comparison:v18CompareWindows(now,days,series.results,growth.results,FEATURES.analyticsFrom,FEATURES.followAnalyticsFrom),tracking_since:FEATURES.analyticsFrom,follow_tracking_since:FEATURES.followAnalyticsFrom,totals:{...summary,followers:followers.n,interactions_per_100_views:engagement(summary.views,summary.likes,summary.comments)},follower_growth:{gained,lost,net:gained-lost,daily:followDaily},goals:goals||{views_target:0,followers_target:0,publications_target:0},period_publications:Number(publications.n)||0,period_views:daily.reduce((sum,x)=>sum+(x.views||0),0),daily,videos:rows.results.map(v=>({...v,interactions_per_100_views:engagement(v.views,v.likes,v.comments),retention:perVideo.get(v.id)||null})),retention:retention.viewers>=5?{avg_seconds:retention.avg_seconds,avg_completion:retention.avg_completion,samples:retention.samples,funnel:v9Funnel(retention)}:null});
}

async function saveCreatorGoals(req,env,user){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const data=await req.json(),days=data.days,views=data.views_target,followers=data.followers_target,publications=data.publications_target??0;
 if(![7,28].includes(days)||![views,followers].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000))return j({error:'Defina metas inteiras entre 0 e 1 bilhão.'},400);
 if(!Number.isSafeInteger(publications)||publications<0||publications>10000)return j({error:'Meta de publicações deve estar entre 0 e 10.000.'},400);
 if(!await rateAllow(env,user.id,'creator_goals',20,60))return rateDenied();
 await env.DB.prepare('INSERT INTO creator_goals(user_id,days,views_target,followers_target,publications_target) VALUES(?,?,?,?,?) ON CONFLICT(user_id,days) DO UPDATE SET views_target=excluded.views_target,followers_target=excluded.followers_target,publications_target=excluded.publications_target').bind(user.id,days,views,followers,publications).run();
 return j({ok:true});
}

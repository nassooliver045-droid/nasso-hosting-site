// Owner-only aggregate data. Never return viewer identities or individual watch history.
async function creatorAnalytics(env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const days=Number(u.searchParams.get('days')||28);
 if(![7,28].includes(days))return j({error:'Escolha 7 ou 28 dias.'},400);
 const now=Date.now(),day=86400000,end=new Date(now).toISOString().slice(0,10),start=new Date(Math.floor(now/day)*day-(days-1)*day).toISOString().slice(0,10);
 const owner=user.id;
 const [summary,series,rows,followers,retention]=await Promise.all([
  env.DB.prepare("SELECT COUNT(*) AS videos,COALESCE(SUM(v.views),0) AS views,COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id)),0) AS likes,COALESCE(SUM((SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id AND c.moderation_status='visible')),0) AS comments FROM videos v WHERE v.owner=? AND v.format='short'").bind(owner).first(),
  env.DB.prepare("SELECT d.day,SUM(d.views) AS views FROM video_daily_views d JOIN videos v ON d.video_id=v.id WHERE v.owner=? AND v.format='short' AND d.day BETWEEN ? AND ? GROUP BY d.day ORDER BY d.day").bind(owner,start,end).all(),
  env.DB.prepare("SELECT v.id,v.title,v.views,v.moderation_status,v.created_at,(SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likes,(SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id AND c.moderation_status='visible') AS comments,COALESCE((SELECT SUM(d.views) FROM video_daily_views d WHERE d.video_id=v.id AND d.day BETWEEN ? AND ?),0) AS period_views FROM videos v WHERE v.owner=? AND v.format='short' ORDER BY period_views DESC,v.views DESC,v.created_at DESC LIMIT 200").bind(start,end,owner).all(),
  env.DB.prepare("SELECT COUNT(*) AS n FROM follows WHERE creator_id=?").bind(owner).first(),
  env.DB.prepare("SELECT COUNT(*) AS samples,COUNT(DISTINCT h.user_id) AS viewers,AVG(h.watched_seconds) AS avg_seconds,AVG(h.completion) AS avg_completion FROM watch_history h JOIN videos v ON v.id=h.video_id JOIN profiles p ON p.user_id=h.user_id WHERE v.owner=? AND v.format='short' AND p.personalized=1 AND h.user_id<>v.owner AND h.watched_seconds>0 AND h.updated_at>=?").bind(owner,Math.max(Math.floor(now/day)*day-(days-1)*day,Date.parse(FEATURES.analyticsFrom))).first()
 ]);
 const daily=Array.from({length:days},(_,i)=>{const date=new Date(Math.floor(now/day)*day-(days-1-i)*day).toISOString().slice(0,10);return {date,views:date<FEATURES.analyticsFrom?null:Number(series.results.find(x=>x.day===date)?.views||0)}});
 return j({days,start,end,tracking_since:FEATURES.analyticsFrom,totals:{...summary,followers:followers.n},period_views:daily.reduce((sum,x)=>sum+(x.views||0),0),daily,videos:rows.results,retention:retention.viewers>=5?{avg_seconds:retention.avg_seconds,avg_completion:retention.avg_completion,samples:retention.samples}:null});
}

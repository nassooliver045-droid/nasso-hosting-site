// Recent, public activity only. No identity, watch history or personal affinities.
const TREND_MIN_VIEWS=3;
function rankTrending(videos,activity){
 const n=x=>Math.max(0,Number(x)||0),byId=new Map(activity.map(x=>[x.video_id,x]));
 const ranked=videos.flatMap(v=>{
  if(v.format!=='short')return [];
  const a=byId.get(v.id);if(!a||n(a.views7)<TREND_MIN_VIEWS)return [];
  const views7=n(a.views7),views2=Math.min(views7,n(a.views2)),comments=n(a.comments);
  return [{id:v.id,category:v.category,views7,views2,comments,score:views7+views2+Math.min(views7,comments*2),created_at:v.created_at}];
 }).sort((a,b)=>b.score-a.score||b.views7-a.views7||b.created_at-a.created_at||a.id.localeCompare(b.id));
 const categories=new Map();
 for(const x of ranked){const c=categories.get(x.category)||{category:x.category,views:0,videos:0};c.views+=x.views7;c.videos++;categories.set(x.category,c);}
 return {items:ranked.slice(0,50).map(({id,views7,views2,comments})=>({id,views7,views2,comments})),categories:[...categories.values()].sort((a,b)=>b.views-a.views||a.category.localeCompare(b.category)).slice(0,6)};
}
async function trendingFor(env,videos,now=Date.now()){
 const day=86400000,today=Math.floor(now/day)*day,format=t=>new Date(t).toISOString().slice(0,10);
 const since=Math.max(today-6*day,Date.parse(FEATURES.analyticsFrom)),end=format(today);
 const start=format(since),recent=format(Math.max(today-day,since));
 const ids=videos.filter(v=>v.format==='short').map(v=>v.id);
 const base={start,end,minimumViews:TREND_MIN_VIEWS,items:[],categories:[],rising:[],recentDays:Math.floor((today-Math.max(today-day,since))/day)+1,previousDays:Math.max(0,Math.floor((Math.max(today-day,since)-since)/day))};
 if(!ids.length||since>today)return base;
 const marks=ids.map(()=>'?').join(',');
 const [views,comments]=await Promise.all([
  env.DB.prepare('SELECT video_id,SUM(views) AS views7,SUM(CASE WHEN day>=? THEN views ELSE 0 END) AS views2 FROM video_daily_views WHERE day BETWEEN ? AND ? AND video_id IN ('+marks+') GROUP BY video_id').bind(recent,start,end,...ids).all(),
  env.DB.prepare("SELECT c.video_id,COUNT(DISTINCT c.user_id) AS comments FROM comments c JOIN videos v ON v.id=c.video_id LEFT JOIN profiles p ON p.user_id=c.user_id WHERE c.user_id<>v.owner AND c.created_at>=? AND c.created_at<=? AND c.moderation_status='visible' AND p.status='active' AND c.video_id IN ("+marks+') GROUP BY c.video_id').bind(since,now,...ids).all()
 ]);
 const commentMap=new Map(comments.results.map(c=>[c.video_id,c.comments]));
 const activity=views.results.map(v=>({...v,comments:commentMap.get(v.video_id)||0}));const ranked=rankTrending(videos,activity);
 return {...base,...ranked,rising:v9Rising(videos,activity,base.previousDays,base.recentDays)};
}

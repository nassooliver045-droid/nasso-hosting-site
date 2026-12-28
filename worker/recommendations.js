// Small, explainable ranking model: freshness and smoothed public engagement,
// optional personal affinities, recent viewing behavior and creator diversity.
function rankVideos(videos, profile, history, likedTopics, now=Date.now(), retention=[]){
 const use=!!profile?.personalized&&profile.status!=='suspended', topics=new Map(),creators=new Map(),seen=new Map();
 const day=86400000,clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
 const num=x=>Number.isFinite(Number(x))?Number(x):0;
 const age=t=>Math.max(0,(now-num(t??now))/day);
 const add=(map,k,n,lo,hi)=>{if(k)map.set(k,clamp((map.get(k)||0)+n,lo,hi))};
 if(use){
  let interests=[];try{const parsed=JSON.parse(profile.interests||'[]');if(Array.isArray(parsed))interests=parsed}catch{}
  for(const topic of interests)topics.set(topic,18);
  for(const row of likedTopics){
   const weight=Math.min(18,Math.log1p(Math.max(0,num(row.n)))*9);
   add(topics,row.category,weight,-16,40);add(creators,row.owner,weight*.7,-12,24);
  }
  for(const row of history){
   seen.set(row.video_id,row);
   const days=age(row.updated_at);if(days>30)continue;
   const decay=Math.exp(-days/14),completion=clamp(num(row.completion),0,1),seconds=num(row.watched_seconds);
   // Very short visits are weak negative evidence; explicit dismissal is stronger.
   const signal=row.dismissed?-7:completion>=.8?9:completion>=.5?5:completion>=.2?1:seconds>=.75&&seconds<2?-3:0;
   add(topics,row.category,signal*decay,-16,44);
   add(creators,row.owner,signal*.65*decay,-12,28);
  }
 }
 const qualityHistory=new Map(retention.filter(x=>num(x.viewers)>=5).map(x=>[x.video_id,x]));
 const pending=videos.filter(v=>!use||!seen.get(v.id)?.dismissed).map(v=>{
  const days=age(v.created_at),views=Math.max(0,num(v.views)),likes=Math.max(0,num(v.likes)),comments=Math.max(0,num(v.comments));
  // Prior smooths tiny samples and caps popularity so newcomers can compete.
  const quality=clamp((likes+Math.min(comments,likes+2)*.5+2)/(Math.max(views,likes)+12),0,1);
  // Retention is a small, smoothed signal from consenting non-owner viewers.
  const r=qualityHistory.get(v.id);
  const retentionSignal=r?12*((clamp(num(r.avg_completion),0,1)*num(r.viewers)+3)/(num(r.viewers)+6)-.5):0;
  const launchBonus=days<=7?8*Math.exp(-days/7)/(1+views/15):0;
  let score=24*Math.exp(-days/9)+quality*18+Math.min(5,Math.log1p(views)*1.1)+retentionSignal+launchBonus;
  if(use&&v.owner===profile.user_id)score-=22;
  if(use){
   const h=seen.get(v.id);
   score+=(topics.get(v.category)||0)+(creators.get(v.owner)||0)+(v.followed?12:0);
   if(h)score-=Math.exp(-age(h.updated_at)/9)*(12+16*clamp(num(h.completion),0,1));
  }
  return {v,score,discovery:(!use||!v.followed)&&!seen.has(v.id)&&(!use||v.owner!==profile.user_id),fresh:days<=7};
 });
 const result=[];
 const counts=new Map();
 // Every fifth slot is an opportunity for a new, unfamiliar creator.
 // Remain within the already filtered, publishable candidate set.
 while(pending.length){
  const discoverySlot=result.length%5===3;
  const alternatives=discoverySlot&&pending.some(x=>x.discovery&&!counts.has(x.v.owner));
  const last=result.slice(-2);let best=-1,bestScore=-Infinity;
  for(let i=0;i<pending.length;i++){
   const {v,score,discovery,fresh}=pending[i];
   if(alternatives&&(!discovery||counts.has(v.owner)))continue;
   const adjusted=score-(counts.get(v.owner)||0)*3-last.reduce((n,x)=>n+(x.owner===v.owner?15:0)+(x.category===v.category?7:0),0)+(alternatives&&fresh?6:0);
   if(adjusted>bestScore){bestScore=adjusted;best=i;}
  }
  const v=pending.splice(best,1)[0].v;result.push(v);counts.set(v.owner,(counts.get(v.owner)||0)+1);
 }
 return result;
}

function v9Rotation(id,now=Date.now()){
 let h=2166136261;for(const c of String(id)+'|'+Math.floor(now/(6*3600000))){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967296;
}
function v9IsSmall(v){return v.creator_followers!==null&&v.creator_followers!==undefined&&Number.isFinite(Number(v.creator_followers))&&Number(v.creator_followers)>=0&&Number(v.creator_followers)<=100;}
// Small, explainable ranking model: freshness and smoothed public engagement,
// optional personal affinities, recent viewing behavior and creator diversity.
function rankVideos(videos, profile, history, likedTopics, now=Date.now(), retention=[],trending={}){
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
   const signal=row.dismissed?-7:completion>=.8?8+Math.min(3,seconds/10):completion>=.5?4+Math.min(3,seconds/10):completion>=.2?1+Math.min(2,seconds/15):seconds>=.75&&seconds<3?-3:seconds>=10?1:0;
   add(topics,row.category,signal*decay,-16,44);
   add(creators,row.owner,signal*.65*decay,-12,28);
  }
 }
 const qualityHistory=new Map(retention.filter(x=>num(x.viewers)>=5).map(x=>[x.video_id,x]));
 const momentum=new Map((trending.rising||[]).map(x=>[x.id,clamp(Math.log1p(Math.max(0,num(x.momentum)))*2,0,6)]));
 const pending=videos.filter(v=>!use||!seen.get(v.id)?.dismissed).map(v=>{
  const days=age(v.created_at),views=Math.max(0,num(v.views)),likes=Math.max(0,num(v.likes)),comments=Math.max(0,num(v.comments));
  // Prior smooths tiny samples and caps popularity so newcomers can compete.
  const quality=clamp((likes+Math.min(comments,likes+2)*.5+2)/(Math.max(views,likes)+12),0,1);
  // Retention is a small, smoothed signal from consenting non-owner viewers.
  const r=qualityHistory.get(v.id);
  const retentionSignal=r?3*clamp(num(r.avg_watched_seconds)/30,0,1)*num(r.viewers)/(num(r.viewers)+6)+12*((clamp(num(r.avg_completion),0,1)*num(r.viewers)+3)/(num(r.viewers)+6)-.5):0;
  const lowReach=days<=14&&views<=100&&Number(v.created_at)<=now;
  const launchBonus=days<=7?8*Math.exp(-days/7)/(1+views/15):0;
  const smallBoost=lowReach&&v9IsSmall(v)?3*Math.exp(-days/14)/(1+views/60):0;
  let score=24*Math.exp(-days/9)+quality*18+Math.min(5,Math.log1p(views)*1.1)+retentionSignal+launchBonus+smallBoost+(momentum.get(v.id)||0);
  if(use&&v.owner===profile.user_id)score-=22;
  if(use){
   const h=seen.get(v.id);
   score+=(topics.get(v.category)||0)+(creators.get(v.owner)||0)+(v.followed?12:0);
   if(h)score-=Math.exp(-age(h.updated_at)/9)*(18+18*clamp(num(h.completion),0,1));
  }
  return {v,score,discovery:(!use||!v.followed)&&!seen.has(v.id)&&(!use||v.owner!==profile.user_id),fresh:days<=7,lowReach,small:v9IsSmall(v)};
 });
 const result=[];
 const counts=new Map();
 // Reserve one in four early slots for an unfamiliar low-reach video when
 // eligible alternatives exist, then keep ordinary ranking/diversity.
 while(pending.length){
  const discoverySlot=result.length%4===3,launchSlot=result.length===1||result.length===9,noveltySlot=use&&seen.size>0&&result.length<30&&result.length%6===5;
  const last=result.slice(-2);
  // Hard creator diversity when alternatives exist, including exploration slots.
  const avoidRepeat=last.length===2&&last[0].owner===last[1].owner&&pending.some(x=>x.v.owner!==last[0].owner);
  let eligible=pending.filter(x=>!avoidRepeat||x.v.owner!==last[0].owner);
  const unfamiliar=x=>x.discovery&&!counts.has(x.v.owner);
  if(launchSlot&&!discoverySlot){const launch=eligible.filter(x=>unfamiliar(x)&&x.fresh&&x.lowReach&&x.small);if(launch.length)eligible=launch;}
  if(discoverySlot){
   const low=eligible.filter(x=>unfamiliar(x)&&x.lowReach);
   const small=low.filter(x=>x.small);
   const freshCreators=eligible.filter(unfamiliar);
   if(small.length)eligible=small;
   else if(low.length)eligible=low;
   else if(freshCreators.length)eligible=freshCreators;
  }
  // Recover unseen content on personalized feeds even when affinity is strong.
  if(noveltySlot&&!discoverySlot){const unseen=eligible.filter(x=>!seen.has(x.v.id)&&x.v.owner!==profile.user_id);if(unseen.length)eligible=unseen;}
  // Prefer a different topic after three consecutive videos on one topic.
  const lastThree=result.slice(-3);
  if(lastThree.length===3&&lastThree.every(v=>v.category===lastThree[0].category)){
   const varied=eligible.filter(x=>x.v.category!==lastThree[0].category);
   if(varied.length)eligible=varied;
  }
  let best=null,bestScore=-Infinity;const recent=result.slice(-6),topicFrequency=new Map();for(const item of recent)topicFrequency.set(item.category,(topicFrequency.get(item.category)||0)+1);
  for(const candidate of eligible){
   const {v,score,fresh,small}=candidate;
   const adjusted=score-(counts.get(v.owner)||0)*5-Math.max(0,(topicFrequency.get(v.category)||0)-2)*3-last.reduce((n,x)=>n+(x.owner===v.owner?16:0)+(x.category===v.category?8:0),0)+(discoverySlot&&fresh?6:0)+(discoverySlot&&small?v9Rotation(v.id,now)*3:0);
   if(adjusted>bestScore){bestScore=adjusted;best=candidate;}
  }
  const v=pending.splice(pending.indexOf(best),1)[0].v;result.push(v);counts.set(v.owner,(counts.get(v.owner)||0)+1);
 }
 return result;
}


// Discovery is a separate, transparent shelf: one recently published,
// low-view video per creator, selected only from already visible candidates.
// Counts are recorded video views, not unique people or creator follower totals.
function discoverLowReach(ranked,viewerId,now=Date.now(),limit=30){
 const day=86400000,owners=new Set();
 const candidates=ranked.filter(v=>v.owner&&v.owner!==viewerId&&v.format==='short'&&Number.isFinite(Number(v.created_at))&&Number(v.created_at)<=now&&now-Number(v.created_at)<=14*day&&Number.isFinite(Number(v.views))&&Number(v.views)>=0&&Number(v.views)<=100);
 const score=v=>Number(v.views)+10*(now-Number(v.created_at))/day+(v9IsSmall(v)?v9Rotation(v.id,now)*8:0);
 const sorted=candidates.map((v,i)=>({v,i})).sort((a,b)=>Number(v9IsSmall(b.v))-Number(v9IsSmall(a.v))||score(a.v)-score(b.v)||a.i-b.i);
 const result=[];
 for(const {v} of sorted){if(owners.has(v.owner))continue;owners.add(v.owner);result.push(v);if(result.length>=limit)break;}
 return result;
}

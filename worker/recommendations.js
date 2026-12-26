// Ranking is deliberately transparent: freshness and popularity for everyone;
// optional topic affinity, following and completion for personalized accounts.
function rankVideos(videos, profile, history, likedTopics, now=Date.now()){
 const use=!!profile?.personalized, topics=new Map(), seen=new Map();
 if(use){
  for(const topic of JSON.parse(profile.interests||'[]'))topics.set(topic,18);
  for(const row of likedTopics)topics.set(row.category,Math.min(36,(topics.get(row.category)||0)+Math.min(18,row.n*6)));
  for(const row of history){
   seen.set(row.video_id,row);
   if(!row.dismissed)topics.set(row.category,Math.min(42,(topics.get(row.category)||0)+Math.min(8,row.completion*8)));
  }
 }
 const pending=videos.filter(v=>!use||!seen.get(v.id)?.dismissed).map(v=>{
  const age=Math.max(0,(now-v.created_at)/86400000);
  const engagement=Math.min(14,Math.log1p(v.likes||0)*4+Math.log1p(v.views||0)*1.1);
  let score=22*Math.exp(-age/7)+engagement;
  if(use){score+=(topics.get(v.category)||0)+(v.followed?16:0)-(seen.has(v.id)?25*seen.get(v.id).completion+5:0);}
  return {v,score};
 });
 const result=[];
 // Reduce runs of the same creator/topic so a few active creators don't dominate.
 while(pending.length){let best=0,bestScore=-Infinity;const last=result.slice(-2);for(let i=0;i<pending.length;i++){const {v,score}=pending[i];const adjusted=score-last.reduce((n,x)=>n+(x.owner===v.owner?12:0)+(x.category===v.category?7:0),0);if(adjusted>bestScore){bestScore=adjusted;best=i;}}
  result.push(pending.splice(best,1)[0].v);
 }
 return result;
}

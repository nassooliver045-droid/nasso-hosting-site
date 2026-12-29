// Optional, ephemeral session affinities. No storage or extra analytics requests.
function sessionSignal(seconds,duration){
 if(!Number.isFinite(seconds)||!Number.isFinite(duration)||duration<=0||seconds<.75)return 0;
 const completion=Math.max(0,Math.min(1,seconds/duration));
 return completion>=.8?4:completion>=.5?2:completion<.2&&seconds<3?-3:0;
}
function sessionTail(items,signals,enabled){
 if(!enabled||!signals.length)return items.slice();
 const recent=signals.slice(-8);
 const ranked=items.map((v,i)=>{
  const affinity=recent.reduce((sum,s,k)=>sum+(s.category===v.category?1:0)*(s.value*(.65+.35*(k+1)/recent.length))+(s.owner===v.owner?s.value*.4:0),0);
  return {v,i,score:Math.max(-8,Math.min(8,affinity))-i*.75};
 }).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.v);
 // Re-rank locally without allowing a sequence of three from one creator
 // when another candidate exists. The original candidate set stays intact.
 const out=[];
 while(ranked.length){
  const last=out.slice(-2);
  let next=0;
  if(last.length===2&&last[0].owner===last[1].owner){
   const different=ranked.findIndex(v=>v.owner!==last[0].owner);
   if(different>=0)next=different;
  }
  out.push(ranked.splice(next,1)[0]);
 }
 return out;
}

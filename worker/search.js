// Accent-insensitive, bounded discovery over visible beta candidates.
function searchText(value){return String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();}
function searchRank(items,query,fields){
 const q=searchText(query).replace(/^[@#]/,'');if(!q)return [];
 const tokens=q.split(/\s+/).filter(Boolean).slice(0,8);
 return items.map((item,i)=>{
  const texts=fields(item).map(([v,w])=>[searchText(v),w]);
  let score=0;
  for(const token of tokens){let best=0;for(const [text,w] of texts)if(text.includes(token))best=Math.max(best,w*(text===token?3:text.startsWith(token)?2:1));if(!best)return null;score+=best;}
  for(const [text,w] of texts)if(text===q)score+=w*2;
  return {item,score,i};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.item);
}

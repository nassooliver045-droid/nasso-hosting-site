// Derive tags from existing text; no duplicate tag records or retroactive migration.
function extractHashtags(title,description){
 const result=new Set(),text=(String(title||'')+'\n'+String(description||'')).normalize('NFC');
 // Only standalone #words, including Portuguese accents; ignore URL fragments.
 for(const hit of text.matchAll(/(?:^|[^\p{L}\p{N}\p{M}_#\/])#([\p{L}\p{N}\p{M}_]+)/gu)){
  const tag=hit[1].toLowerCase().normalize('NFC');
  if([...tag].length>40||!/[\p{L}\p{N}]/u.test(tag))continue;
  result.add(tag);if(result.size>=12)break;
 }
 return [...result];
}
function hashtagIndex(videos,trending){
 const counts=new Map(),recent=new Map(trending.items.map(t=>[t.id,Number(t.views7)||0]));
 for(const v of videos){
  if(v.format!=='short')continue;
  for(const tag of new Set(v.hashtags||[])){
   const item=counts.get(tag)||{tag,videos:0,recentViews:0};
   item.videos++;item.recentViews+=recent.get(v.id)||0;counts.set(tag,item);
  }
 }
 return [...counts.values()].sort((a,b)=>b.recentViews-a.recentViews||b.videos-a.videos||a.tag.localeCompare(b.tag,'pt-BR'));
}

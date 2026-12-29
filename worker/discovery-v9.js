// Fixed budgets: avoid streaming every row or giving a single prolific creator the whole feed.
const V9_LANES={recent:120,discovery:45,trending:35,following:30,interests:40};
function v9UnionLanes(...lanes){return [...new Set(lanes.flat().map(x=>typeof x==='string'?x:x.id).filter(Boolean))];}
async function v9FeedRows(env,user,profile,now=Date.now()){
 const viewer=user?.id||'',day=86400000,start=new Date(Math.floor(now/day)*day-6*day).toISOString().slice(0,10);
 let topics=[];
 if(profile?.personalized&&profile.status==='active'){
  try{const parsed=JSON.parse(profile.interests||'[]');if(Array.isArray(parsed))topics=[...new Set(parsed.filter(x=>typeof x==='string'&&x.length<=50))].slice(0,8)}catch{}
 }
 const topicMarks=topics.length?topics.map(()=>'?').join(','):'NULL';
 const sql=`WITH visible AS (
 SELECT v.id,v.owner,v.category,v.created_at,v.views FROM videos v JOIN profiles p ON p.user_id=v.owner
 WHERE v.moderation_status='published' AND v.format='short' AND p.status='active' AND v.created_at<=?
 AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?))
 ), recent AS (SELECT id FROM visible ORDER BY created_at DESC,id LIMIT 120),
 topic_rank AS (SELECT id,category,ROW_NUMBER() OVER(PARTITION BY category ORDER BY created_at DESC,id) AS topic_pos FROM visible WHERE category IN (${topicMarks}) AND owner<>?),
 topic_lane AS (SELECT id FROM topic_rank WHERE topic_pos<=10 ORDER BY topic_pos,category,id LIMIT 40),
 low_rank AS (SELECT id,owner,views,created_at,ROW_NUMBER() OVER(PARTITION BY owner ORDER BY views ASC,created_at DESC,id) AS n FROM visible WHERE views<=100 AND created_at>=? AND owner<>?),
 low AS (SELECT l.id FROM low_rank l WHERE l.n=1 ORDER BY CASE WHEN (SELECT COUNT(*) FROM follows f JOIN profiles fp ON fp.user_id=f.user_id AND fp.status='active' WHERE f.creator_id=l.owner)<=100 THEN 0 ELSE 1 END,FLOOR(l.views/10.0),md5(l.id||?),l.id LIMIT 45),
 hot AS (SELECT v.id FROM visible v JOIN video_daily_views d ON d.video_id=v.id WHERE d.day>=? AND d.day<=? GROUP BY v.id HAVING SUM(d.views)>=3 ORDER BY SUM(d.views) DESC,v.id LIMIT 35),
 followed AS (SELECT v.id FROM visible v JOIN follows f ON f.creator_id=v.owner WHERE f.user_id=? AND ?=1 ORDER BY v.created_at DESC,v.id LIMIT 30)
 SELECT id FROM recent UNION SELECT id FROM low UNION SELECT id FROM hot UNION SELECT id FROM followed UNION SELECT id FROM topic_lane`;
 const ids=(await env.DB.prepare(sql).bind(now,viewer,viewer,...topics,viewer,now-14*day,viewer,String(Math.floor(now/(6*3600000))),start,new Date(now).toISOString().slice(0,10),viewer,profile?.personalized&&profile.status==='active'?1:0).all()).results.map(r=>r.id);
 if(!ids.length)return [];
 const rows=await getVideos(env,user,null,false,null,270,null,ids);
 const owners=[...new Set(rows.map(v=>v.owner).filter(Boolean))];if(!owners.length)return rows;
 const counts=await env.DB.prepare("SELECT f.creator_id,COUNT(*) AS n FROM follows f JOIN profiles p ON p.user_id=f.user_id AND p.status='active' WHERE f.creator_id IN ("+owners.map(()=>'?').join(',')+') GROUP BY f.creator_id').bind(...owners).all();
 const byOwner=new Map(counts.results.map(r=>[r.creator_id,Number(r.n)||0]));
 return rows.map(v=>({...v,creator_followers:byOwner.get(v.owner)||0}));
}
// Use only a bounded, time-stable tie rotation: no user identifiers or random fake activity.
function v9Rising(videos,activity,previousDays,recentDays){
 if(previousDays<1||recentDays<1)return [];
 const byId=new Map(videos.filter(v=>v.format==='short').map(v=>[v.id,v]));
 return activity.filter(a=>byId.has(a.video_id)&&Number(a.views2)>=3).map(a=>{
  const recent=Math.max(0,Number(a.views2)||0),total=Math.max(recent,Number(a.views7)||0),prior=total-recent;
  const momentum=recent/recentDays-prior/previousDays;
  return {id:a.video_id,views2:recent,views7:total,prior_views:prior,momentum};
 }).filter(a=>a.momentum>0).sort((a,b)=>b.momentum-a.momentum||b.views2-a.views2||a.id.localeCompare(b.id)).slice(0,30);
}
async function v9Following(env,user){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const ids=await env.DB.prepare("SELECT v.id FROM videos v JOIN follows f ON f.creator_id=v.owner JOIN profiles p ON p.user_id=v.owner WHERE f.user_id=? AND v.moderation_status='published' AND v.format='short' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?)) ORDER BY v.created_at DESC LIMIT 200").bind(user.id,user.id,user.id).all();
 return j({videos:ids.results.length?await getVideos(env,user,null,false,null,200,null,ids.results.map(x=>x.id)):[]});
}
// SQL matching is literal, accent-insensitive for Portuguese, and narrows before loading metadata.
const V9_ACCENTS='áàâãäéèêëíìîïóòôõöúùûüçñ';
const V9_PLAIN='aaaaaeeeeiiiiooooouuuucn';
function v9SqlText(expr){return "translate(lower("+expr+"),'"+V9_ACCENTS+"','"+V9_PLAIN+"')";}
function v9Tokens(query){return searchText(query).replace(/^[@#]/,'').split(/\s+/).filter(Boolean).slice(0,8);}
function v9LiteralWhere(tokens,expression){return tokens.map(()=> 'POSITION(? IN '+expression+')>0').join(' AND ');}
function v9OneEdit(a,b){if(a===b)return 0;if(Math.abs(a.length-b.length)>1)return 2;let i=0,k=0,edits=0;while(i<a.length&&k<b.length){if(a[i]===b[k]){i++;k++;continue;}if(++edits>1)return 2;if(a.length>=b.length)i++;if(b.length>=a.length)k++;}return edits+Number(i<a.length||k<b.length);}
function v9Fuzzy(items,query,fields){
 const [q,...rest]=v9Tokens(query);if(!q||q.length<5||rest.length||!/^\p{L}+$/u.test(q))return [];
 return items.map((item,i)=>{let score=0;for(const [text,w] of fields(item)){for(const word of searchText(text).split(/[^\p{L}\p{N}]+/u)){if(word.length>=4&&v9OneEdit(q,word)<=1)score=Math.max(score,w);}}return {item,i,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.item);
}
const v9VideoFields=v=>[[v.title,9],[v.author,5],[v.handle,7],[v.description,2],[v.category,4],...(v.hashtags||[]).map(t=>[t,6])];
const v9CreatorFields=p=>[[p.handle,10],[p.display_name,8],[p.bio,2]];
async function v9Search(env,user,query,category='Todos',sort='relevance'){
 const tokens=v9Tokens(query),tag=query.startsWith('#'),handle=query.startsWith('@');
 if(!tokens.length)return {videos:[],creators:[],hashtags:[],fuzzy:false};
 const videoExpr=v9SqlText(handle?'p.handle':tag?"concat_ws(' ',v.title,v.description)":"concat_ws(' ',v.title,v.description,v.category,p.display_name,p.handle)");
 const videoTokens=tag?tokens.map((t,i)=>i===0?'#'+t:t):tokens;
 const catFilter=category!=='Todos'?' AND v.category=?':'';
 const profileExpr=v9SqlText(handle?'p.handle':"concat_ws(' ',p.handle,p.display_name,p.bio)");
 const [ids,people]=await Promise.all([
  env.DB.prepare("SELECT v.id FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.moderation_status='published' AND v.format='short' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?)) AND "+v9LiteralWhere(videoTokens,videoExpr)+catFilter+" ORDER BY "+(sort==='views'?'v.views DESC,':'')+"v.created_at DESC LIMIT 220").bind(user.id,user.id,...videoTokens,...(category!=='Todos'?[category]:[])).all(),
  tag||category!=='Todos'?{results:[]}:env.DB.prepare("SELECT p.handle,p.display_name,p.bio,p.avatar_version,(SELECT COUNT(*) FROM follows f JOIN profiles fp ON fp.user_id=f.user_id WHERE f.creator_id=p.user_id AND fp.status='active') AS followers FROM profiles p WHERE p.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=?)) AND "+v9LiteralWhere(tokens,profileExpr)+" ORDER BY p.created_at DESC LIMIT 100").bind(user.id,user.id,...tokens).all()
 ]);
 const candidates=ids.results.length?await getVideos(env,user,null,false,null,220,null,ids.results.map(x=>x.id)):[];
 let videos=searchRank(candidates,query,tag?v=>(v.hashtags||[]).map(t=>[t,8]):handle?v=>[[v.handle,10]]:v9VideoFields);
 let creators=tag?[]:searchRank(people.results,query,handle?p=>[[p.handle,10]]:v9CreatorFields),fuzzy=false;
 if(!ids.results.length&&!creators.length&&!tag&&!handle&&tokens.length===1&&tokens[0].length>=5){
  const fallback=await getVideos(env,user,null,false,null,120);
  videos=v9Fuzzy(fallback.filter(v=>category==='Todos'||v.category===category),query,v=>[[v.title,9],[v.author,5],[v.handle,8],[v.category,4]]);fuzzy=videos.length>0;
 }
 if(sort==='recent')videos.sort((a,b)=>b.created_at-a.created_at);
 if(sort==='views')videos.sort((a,b)=>b.views-a.views||b.created_at-a.created_at);
 const tags=hashtagIndex(candidates,{items:[]});
 return {videos:videos.slice(0,60),creators:creators.slice(0,30),hashtags:searchRank(tags,query,t=>[[t.tag,10]]).slice(0,24),fuzzy};
}
// Distribution represents maximum recorded progress across account/video pairs, not a second-by-second retention curve.
function v9Funnel(row){
 if(!row||Number(row.viewers)<10||Number(row.samples)<10)return null;
 const total=Number(row.samples);return [25,50,75,95].map(n=>({threshold:n,percent:Math.max(0,Math.min(100,Math.round(100*(Number(row['reach'+n])||0)/total)))}));
}
const V9_FUNNEL_SQL=[25,50,75,95].map(n=>"SUM(CASE WHEN h.completion>="+n/100+" THEN 1 ELSE 0 END) AS reach"+n).join(',');

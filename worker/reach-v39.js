// Only recent deduplication records, not total audience or all people.
function v39ReachCount(n){n=Number(n)||0;return n>=5?n:null;}
async function v39Reach(env,user,now=Date.now()){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const day=Math.floor(now/86400000)*86400000;
 const [total,rows]=await Promise.all([
  env.DB.prepare("SELECT COUNT(DISTINCT w.viewer_id) AS n FROM video_view_windows w JOIN videos v ON v.id=w.video_id JOIN profiles p ON p.user_id=w.viewer_id WHERE v.owner=? AND v.format='short' AND v.moderation_status='published' AND p.status='active' AND w.viewer_id<>v.owner AND w.window_start BETWEEN ? AND ?").bind(user.id,day-86400000,day).first(),
  env.DB.prepare("SELECT v.id,v.title,COUNT(DISTINCT CASE WHEN p.status='active' AND w.viewer_id<>v.owner THEN w.viewer_id ELSE NULL END) AS n FROM videos v LEFT JOIN video_view_windows w ON w.video_id=v.id AND w.window_start BETWEEN ? AND ? LEFT JOIN profiles p ON p.user_id=w.viewer_id WHERE v.owner=? AND v.format='short' AND v.moderation_status='published' GROUP BY v.id,v.title ORDER BY n DESC,v.id LIMIT 100").bind(day-86400000,day,user.id).all()
 ]);
 return j({from:day-86400000,to:now,reach:v39ReachCount(total.n),items:rows.results.map(x=>({id:x.id,title:x.title,reach:v39ReachCount(x.n)})),minimum:5,scope:'Contas distintas ativas com registros de visualização disponíveis no dia UTC atual e anterior; hoje é parcial. Não é alcance histórico nem pessoas únicas.'});
}

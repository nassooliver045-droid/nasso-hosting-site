const DAY=86400000;
const fields=['accounts','profiles','feed','published','d1_eligible','d1_returned','d7_eligible','d7_returned','referred'];
export function funnelMetrics(row,now,start,end,started){
 const counts=Object.fromEntries(fields.map(k=>[k,Number(row[k]||0)]));
 const ratio=(n,d)=>d>0?Math.round(1000*n/d)/10:null;
 return {counts,rates:{profile:ratio(counts.profiles,counts.accounts),feed:ratio(counts.feed,counts.accounts),publish:ratio(counts.published,counts.accounts),day1:ratio(counts.d1_returned,counts.d1_eligible),day7:ratio(counts.d7_returned,counts.d7_eligible)},start,end,started_at:started,as_of:now,timezone:'UTC'};
}
export async function conversionFunnel(pool,days=28,now=Date.now()){
 if(![7,28].includes(days))throw Error('Invalid period');
 const started=Number((await pool.query('SELECT started_at FROM beta_presence_tracking WHERE singleton=1')).rows[0]?.started_at);if(!Number.isFinite(started))throw Error('Tracking not initialized');
 const today=Math.floor(now/DAY),start=Math.max(started,(today-days)*DAY),end=today*DAY;
 const row=(await pool.query(`WITH cohort AS (
 SELECT a.user_id,a.first_seen,a.first_seen/86400000 AS first_day
 FROM beta_account_access a WHERE a.first_seen >= $1 AND a.first_seen < $2
 )
 SELECT COUNT(*) AS accounts,
 COUNT(*) FILTER (WHERE EXISTS(SELECT 1 FROM profiles p WHERE p.user_id=c.user_id AND p.status='active')) AS profiles,
 COUNT(*) FILTER (WHERE EXISTS(SELECT 1 FROM beta_first_feed f WHERE f.user_id=c.user_id AND f.first_seen>=$1)) AS feed,
 COUNT(*) FILTER (WHERE EXISTS(SELECT 1 FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.owner=c.user_id AND p.status='active' AND v.format='short' AND v.moderation_status='published')) AS published,
 COUNT(*) FILTER(WHERE c.first_day+1<$3) AS d1_eligible,
 COUNT(*) FILTER(WHERE c.first_day+1<$3 AND EXISTS(SELECT 1 FROM beta_presence_daily d WHERE d.user_id=c.user_id AND d.day=c.first_day+1)) AS d1_returned,
 COUNT(*) FILTER(WHERE c.first_day+7<$3) AS d7_eligible,
 COUNT(*) FILTER(WHERE c.first_day+7<$3 AND EXISTS(SELECT 1 FROM beta_presence_daily d WHERE d.user_id=c.user_id AND d.day=c.first_day+7)) AS d7_returned,
 COUNT(*) FILTER(WHERE EXISTS(SELECT 1 FROM creator_invite_attributions a WHERE a.user_id=c.user_id AND a.verified_at IS NOT NULL)) AS referred
 FROM cohort c`,[start,end,today])).rows[0];
 return funnelMetrics(row,now,start,end,started);
}

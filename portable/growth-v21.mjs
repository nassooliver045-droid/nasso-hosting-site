// Authenticated account-days, not browser visits. All days are UTC.
const DAY=86400000;
export const utcDay=ms=>Math.floor(ms/DAY);
const isoDay=d=>new Date(d*DAY).toISOString().slice(0,10);
export function createDailyPresence(pool,clock=Date.now){
 const recorded=new Map(),pending=new Map();
 async function record(id){
  if(typeof id!=='string'||!id)return;
  const day=utcDay(clock()),key=day+':'+id;
  if(recorded.has(key))return;
  if(pending.has(key))return pending.get(key);
  const task=pool.query('INSERT INTO beta_presence_daily(user_id,day) VALUES($1,$2) ON CONFLICT(user_id,day) DO NOTHING',[id,day]).then(()=>{
   recorded.set(key,true);if(recorded.size>2048)recorded.delete(recorded.keys().next().value);
  }).finally(()=>pending.delete(key));
  pending.set(key,task);return task;
 }
 async function snapshot(days=7){
  if(![7,28].includes(days))throw Error('Invalid period');
  const now=clock(),end=utcDay(now),start=end-days+1;
  const tracking=(await pool.query('SELECT started_at FROM beta_presence_tracking WHERE singleton=1')).rows[0];
  if(!tracking)throw Error('Daily presence not initialized');
  const startedAt=Number(tracking.started_at),firstDay=utcDay(startedAt);
  const rows=(await pool.query(`WITH observed AS (
     SELECT p.user_id,p.day,a.first_seen FROM beta_presence_daily p JOIN beta_account_access a USING(user_id)
     WHERE p.day BETWEEN $1 AND $2
   ), by_account AS (SELECT user_id,COUNT(*) AS visits,MIN(first_seen) AS first_seen FROM observed GROUP BY user_id)
   SELECT 'day' AS kind,day,COUNT(*) AS active,COUNT(*) FILTER (WHERE first_seen>=day*86400000 AND first_seen<(day+1)*86400000) AS new_accounts,0 AS repeaters FROM observed GROUP BY day
   UNION ALL SELECT 'period',NULL,COUNT(*),COUNT(*) FILTER (WHERE first_seen>=$1*86400000 AND first_seen<($2+1)*86400000),COUNT(*) FILTER(WHERE visits>1) FROM by_account`,[Math.max(start,firstDay),end])).rows;
  const period=rows.find(r=>r.kind==='period'),daily=new Map(rows.filter(r=>r.kind==='day').map(r=>[Number(r.day),r]));
  const counts=r=>({active:Number(r?.active||0),new_accounts:Number(r?.new_accounts||0),returning:Number(r?.active||0)-Number(r?.new_accounts||0)});
  return {days,started_at:startedAt,as_of:now,timezone:'UTC',observed_days:Math.max(0,end-Math.max(start,firstDay)+1),partial_period:start<=firstDay,
   period:{...counts(period),repeaters:Number(period?.repeaters||0)},
   daily:Array.from({length:days},(_,i)=>{const day=start+i;return {date:isoDay(day),partial:day===firstDay||day===end,...(day<firstDay?{active:null,new_accounts:null,returning:null}:counts(daily.get(day)))};})};
 }
 return {record,snapshot};
}

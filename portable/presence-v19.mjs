// One row per verified account, even across browsers and process restarts.
export const PRESENCE_WINDOW=5*60*1000;
export function createPresence(pool,clock=Date.now){
 const recent=new Map(),pending=new Map();
 async function record(id){
  if(typeof id!=='string'||!id)return;
  const now=clock(),prior=recent.get(id);
  if(prior!==undefined&&now-prior<45000)return;
  if(pending.has(id))return pending.get(id);
  const task=pool.query(`INSERT INTO beta_account_access(user_id,first_seen,last_seen) VALUES($1,$2,$2)
   ON CONFLICT(user_id) DO UPDATE SET last_seen=GREATEST(beta_account_access.last_seen,excluded.last_seen)
   WHERE beta_account_access.last_seen IS NULL OR beta_account_access.last_seen<=excluded.last_seen-30000`,[id,now]).then(()=>{
   recent.delete(id);recent.set(id,now);if(recent.size>2048)recent.delete(recent.keys().next().value);
  }).finally(()=>pending.delete(id));
  pending.set(id,task);return task;
 }
 async function snapshot(){
  const now=clock(),r=(await pool.query(`SELECT COUNT(*) AS total,
   COUNT(*) FILTER(WHERE last_seen BETWEEN $1 AND $4) AS active_5m,
   COUNT(*) FILTER(WHERE last_seen BETWEEN $2 AND $4) AS active_24h,
   COUNT(*) FILTER(WHERE last_seen BETWEEN $3 AND $4) AS active_7d
   FROM beta_account_access`,[now-PRESENCE_WINDOW,now-86400000,now-7*86400000,now])).rows[0];
  return {total:Number(r.total),active_5m:Number(r.active_5m),active_24h:Number(r.active_24h),active_7d:Number(r.active_7d),as_of:now,window_minutes:5};
 }
 return {record,snapshot};
}
export function presenceEntry(path,method,status){return method==='GET'&&status===200&&['/','/api/me','/api/videos'].includes(path);}

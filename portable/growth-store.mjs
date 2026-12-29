import {utcDay,feedbackInput} from './growth-policy.mjs';
export function createGrowthStore(pool){
 const seen=new Set(),pending=new Map();let cachedDay='',prunedDay='';
 async function landing(source){await pool.query('INSERT INTO beta_landing_daily(day,source,loads) VALUES($1,$2,1) ON CONFLICT(day,source) DO UPDATE SET loads=beta_landing_daily.loads+1',[utcDay(),source]);}
 async function activity(id){
  const now=Date.now(),day=utcDay(now),key=day+':'+id;
  if(day!==cachedDay){seen.clear();cachedDay=day;}if(seen.has(id))return;
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{const c=await pool.connect();try{await c.query('BEGIN');
   await c.query('INSERT INTO beta_active_daily(user_id,day) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,day]);
   await c.query('INSERT INTO beta_first_feed(user_id,first_seen) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,now]);
   await c.query('COMMIT');if(day===cachedDay){seen.add(id);if(seen.size>4096)seen.delete(seen.values().next().value);}
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  if(prunedDay!==day){prunedDay=day;try{await pool.query("DELETE FROM beta_active_daily WHERE day<$1",[utcDay(now-30*86400000)])}catch(e){prunedDay='';console.error('Feed analytics cleanup failed',e.name)}}
  })().finally(()=>pending.delete(key));pending.set(key,task);return task;
 }
 async function feedback(id,category,body){
  const f=feedbackInput(category,body);if(!f)return {ok:false,message:'Escolha uma categoria e escreva de 10 a 1000 caracteres.'};
  const c=await pool.connect();try{await c.query('BEGIN');
   // Per-account serialization prevents concurrent bypass of the daily cap.
   await c.query('SELECT pg_advisory_xact_lock(74162030,hashtext($1))',[id]);
   const n=Number((await c.query('SELECT COUNT(*) AS n FROM beta_feedback WHERE user_id=$1 AND created_at>=$2',[id,Date.now()-86400000])).rows[0].n);
   if(n>=3){await c.query('COMMIT');return {ok:false,message:'Limite de três sugestões a cada 24 horas.'};}
   const now=Date.now();await c.query('INSERT INTO beta_feedback(id,user_id,category,body,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$5)',[crypto.randomUUID(),id,f.category,f.body,now]);await c.query('COMMIT');return {ok:true};
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }
 async function mine(id){return (await pool.query('SELECT category,body,status,created_at FROM beta_feedback WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',[id])).rows;}
 async function update(id,status){if(!['reviewed','planned'].includes(status))return false;return !!(await pool.query('UPDATE beta_feedback SET status=$1,updated_at=$2 WHERE id=$3',[status,Date.now(),id])).rowCount;}
 async function snapshot(){
  const now=Date.now(),today=utcDay(now),start=utcDay(now-6*86400000),startMs=Date.parse(start);
  const [landing,active,first,profiles,creators,notes]=await Promise.all([
   pool.query('SELECT day,source,loads FROM beta_landing_daily WHERE day BETWEEN $1 AND $2 ORDER BY day',[start,today]),
   pool.query('SELECT day,COUNT(*) AS n FROM beta_active_daily WHERE day BETWEEN $1 AND $2 GROUP BY day',[start,today]),
   pool.query('SELECT COUNT(*) AS n FROM beta_first_feed WHERE first_seen>=$1',[startMs]),
   pool.query('SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN created_at >= $1 THEN 1 ELSE 0 END),0) AS recent FROM profiles',[startMs]),
   pool.query("SELECT COUNT(DISTINCT owner) AS n FROM videos WHERE format='short' AND moderation_status='published' AND created_at>=$1",[startMs]),
   pool.query("SELECT f.id,f.category,f.body,f.status,f.created_at,p.handle FROM beta_feedback f LEFT JOIN profiles p ON p.user_id=f.user_id ORDER BY CASE WHEN f.status='new' THEN 0 ELSE 1 END,f.created_at DESC LIMIT 50")
  ]);
  const sources={};let loads=0;for(const r of landing.rows){const n=Number(r.loads);loads+=n;sources[r.source]=(sources[r.source]||0)+n;}
  const daily=Array.from({length:7},(_,i)=>{const day=utcDay(now-(6-i)*86400000);if(day<'2026-12-26')return {day,loads:null,active:null};return {day,loads:landing.rows.filter(x=>x.day===day).reduce((n,x)=>n+Number(x.loads),0),active:Number(active.rows.find(x=>x.day===day)?.n||0)}});
  return {start,today,trackingSince:'2026-12-26',loads,sources,daily,activeToday:daily.at(-1).active,firstFeed:Number(first.rows[0].n),profilesTotal:Number(profiles.rows[0].total),profilesRecent:Number(profiles.rows[0].recent),creators:Number(creators.rows[0].n),feedback:notes.rows};
 }
 return {landing,activity,feedback,mine,update,snapshot};
}

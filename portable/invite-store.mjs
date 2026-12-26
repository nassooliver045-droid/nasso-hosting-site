import {GROUP_LIMIT,WAITLIST_LIMIT,normalizedEmail,validEmail,waitlistOpen,remainingSlots,meaningfulName} from './invite-policy.mjs';
export function createInviteStore(pool,fixedEmails){
 const fixed=[...new Set(fixedEmails.map(normalizedEmail))],fixedSet=new Set(fixed);
 async function locked(fn){const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(74162029)');const r=await fn(c);await c.query('COMMIT');return r}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
 const settings=async(c=pool)=>(await c.query('SELECT responsible_name,waitlist_open FROM beta_launch_settings WHERE id=1')).rows[0];
 const approved=async(c=pool)=>(await c.query("SELECT email FROM beta_invites WHERE status='approved'")).rows.map(x=>x.email);
 async function count(){return new Set([...fixed,...await approved()]).size;}
 async function isAllowed(email){return fixedSet.has(normalizedEmail(email))||Boolean((await pool.query("SELECT 1 FROM beta_invites WHERE email=$1 AND status='approved'",[normalizedEmail(email)])).rowCount);}
 async function request(email){email=normalizedEmail(email);if(!validEmail(email))return {ok:false};return locked(async c=>{
  if(!waitlistOpen(await settings(c)))return {ok:false,closed:true};
  // Global throttle and bounded queue; no public email enumeration or automatic messages.
  const window=Math.floor(Date.now()/60000)*60000;
  const r=await c.query("INSERT INTO auth_rate_limits(email,action,window_start,count) VALUES('__beta_waitlist__','request', $1,1) ON CONFLICT(email,action,window_start) DO UPDATE SET count=auth_rate_limits.count+1 RETURNING count",[window]);
  if(Number(r.rows[0].count)===1)await c.query('DELETE FROM auth_rate_limits WHERE window_start<$1',[Date.now()-86400000]);
  if(Number(r.rows[0].count)>12)return {ok:false,rate:true};
  const n=Number((await c.query('SELECT COUNT(*) AS n FROM beta_invites')).rows[0].n);
  if(n>=WAITLIST_LIMIT||fixedSet.has(email))return {ok:true};
  const now=Date.now();await c.query("INSERT INTO beta_invites(email,status,source,created_at,updated_at,consent_at) VALUES($1,'pending','public',$2,$2,$2) ON CONFLICT(email) DO NOTHING",[email,now]);return {ok:true};
 });}
 async function decide(email,action){email=normalizedEmail(email);if(!validEmail(email)||!['approve','decline'].includes(action))return {ok:false,message:'E-mail ou ação inválida.'};return locked(async c=>{
  if(fixedSet.has(email))return {ok:false,message:'Este e-mail já está autorizado na configuração original.'};
  const old=(await c.query('SELECT status FROM beta_invites WHERE email=$1',[email])).rows[0];
  if(action==='decline'){if(old?.status!=='pending')return {ok:false,message:'Apenas pedidos pendentes podem ser recusados.'};await c.query("UPDATE beta_invites SET status='declined',updated_at=$2 WHERE email=$1",[email,Date.now()]);return {ok:true};}
  if(old?.status==='approved')return {ok:true};
  if(remainingSlots(fixed,await approved(c))===0)return {ok:false,message:'O limite de 20 e-mails autorizados foi atingido.'};
  const now=Date.now();
  await c.query("INSERT INTO beta_invites(email,status,source,created_at,updated_at,consent_at) VALUES($1,'approved','manual',$2,$2,$2) ON CONFLICT(email) DO UPDATE SET status='approved',updated_at=excluded.updated_at,consent_at=excluded.consent_at",[email,now]);
  return {ok:true};
 });}
 async function saveSettings(name,open){const clean=String(name||'').trim().slice(0,160);if(open&&!meaningfulName(clean))return {ok:false,message:'Informe o nome legal real do responsável antes de abrir a lista.'};await pool.query('UPDATE beta_launch_settings SET responsible_name=$1,waitlist_open=$2 WHERE id=1',[clean,open?1:0]);return {ok:true};}
 async function adminSnapshot(){const [s,r,invited]=await Promise.all([settings(),pool.query("SELECT email,status,source,created_at,updated_at FROM beta_invites ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 120"),count()]);return {settings:s,items:r.rows,invited,limit:GROUP_LIMIT,staticCount:fixed.length};}
 return {settings,isAllowed,count,request,decide,saveSettings,adminSnapshot};
}

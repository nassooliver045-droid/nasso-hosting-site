import {validUUID} from './public-samples-v31.mjs';
import {safeSharedDestination} from './deep-links-v20.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
export function referralFromNext(next){const safe=safeSharedDestination(next);const code=safe?new URL(safe,'https://vertice.invalid').searchParams.get('ref'):null;return validUUID(code)?code:null;}
export function createReferrals(pool,clock=Date.now){
 const confirmed=new Map(),pending=new Map();
 async function register(id,next){
  const code=referralFromNext(next);if(!code||typeof id!=='string'||!id||id.length>200)return;
  await pool.query("INSERT INTO creator_invite_attributions(user_id,code,registered_at) SELECT $1,c.code,$3 FROM creator_invite_codes c JOIN profiles p ON p.user_id=c.user_id WHERE c.code=$2 AND p.status='active' AND c.user_id<>$1 AND NOT EXISTS(SELECT 1 FROM beta_account_access a WHERE a.user_id=$1) ON CONFLICT(user_id) DO NOTHING",[id,code,clock()]);confirmed.delete(id);
 }
 async function confirm(id){
  if(!id||confirmed.has(id))return;if(pending.has(id))return pending.get(id);
  const task=pool.query("UPDATE creator_invite_attributions AS a SET verified_at=$2 FROM creator_invite_codes c JOIN profiles p ON p.user_id=c.user_id WHERE a.user_id=$1 AND a.verified_at IS NULL AND a.code=c.code AND p.status='active' AND c.user_id<>$1 AND a.registered_at>=$2-2592000000",[id,clock()]).then(()=>{confirmed.set(id,true);if(confirmed.size>2048)confirmed.delete(confirmed.keys().next().value)}).finally(()=>pending.delete(id));pending.set(id,task);return task;
 }
 async function creator(req,account){
  if(!account)return json({error:'Entre na conta.'},401);
  const id=account.id,profile=(await pool.query("SELECT 1 FROM profiles WHERE user_id=$1 AND status='active'",[id])).rows[0];if(!profile)return json({error:'Crie um perfil ativo.'},403);
  if(req.method==='POST')await pool.query("INSERT INTO creator_invite_codes(user_id,code,created_at) SELECT user_id,$2,$3 FROM profiles WHERE user_id=$1 AND status='active' ON CONFLICT(user_id) DO NOTHING",[id,crypto.randomUUID(),clock()]);
  else if(req.method!=='GET')return json({error:'Método indisponível.'},405);
  const r=(await pool.query("SELECT c.code,COUNT(a.user_id) FILTER(WHERE a.verified_at IS NOT NULL) AS verified,COUNT(a.user_id) FILTER(WHERE a.verified_at IS NOT NULL AND p.status='active') AS active_profiles FROM creator_invite_codes c LEFT JOIN creator_invite_attributions a ON a.code=c.code LEFT JOIN profiles p ON p.user_id=a.user_id WHERE c.user_id=$1 GROUP BY c.code",[id])).rows[0];return json({code:r?.code||null,verified:Number(r?.verified||0),active_profiles:Number(r?.active_profiles||0),rewards:false});
 }
 return {register,confirm,creator};
}

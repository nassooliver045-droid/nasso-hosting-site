// Pre-enrollment only. No ledger, revenue recognition, payment rails or cash balances.
const CP_REQUIREMENTS={videos:5,followers:25,views28:250};
const CP_MODE={mode:'pre_enrollment',payouts_enabled:false,revenue_enabled:false,currency:'BRL',proposed_creator_share:70,proposed_platform_share:30};
function programReadiness(eligibility,enrollment){
 const keys=Object.keys(CP_REQUIREMENTS),remaining=Object.fromEntries(keys.map(k=>[k,Math.max(0,CP_REQUIREMENTS[k]-Number(eligibility.counts[k]||0))]));
 const met=keys.filter(k=>remaining[k]===0).length,status=enrollment?.status||'not_enrolled';
 const stage=!eligibility.active?'profile':met<keys.length?'criteria':status==='approved_pilot'?'pilot_approved':status==='pending'?'review_pending':status==='declined'?'review_declined':'apply';
 return {remaining,criteria_met:met,criteria_total:keys.length,stage,review_status:status,payouts_enabled:false,revenue_enabled:false};
}
async function creatorProgramEligibility(env,id){
 const since=new Date(Math.floor(Date.now()/86400000)*86400000-27*86400000).toISOString().slice(0,10);
 const [p,v,f,w]=await Promise.all([
  profileOf(env,id),
  env.DB.prepare("SELECT COUNT(*) AS n FROM videos WHERE owner=? AND format='short' AND moderation_status='published'").bind(id).first(),
  env.DB.prepare("SELECT COUNT(*) AS n FROM follows f JOIN profiles p ON p.user_id=f.user_id WHERE f.creator_id=? AND p.status='active'").bind(id).first(),
  env.DB.prepare("SELECT COALESCE(SUM(d.views),0) AS n FROM video_daily_views d JOIN videos v ON v.id=d.video_id WHERE v.owner=? AND v.format='short' AND v.moderation_status='published' AND d.day>=?").bind(id,since).first()
 ]);
 const counts={videos:Number(v.n),followers:Number(f.n),views28:Number(w.n)},active=p?.status==='active';
 return {active,counts,requirements:CP_REQUIREMENTS,eligible:!!active&&Object.keys(CP_REQUIREMENTS).every(k=>counts[k]>=CP_REQUIREMENTS[k])};
}
async function programRisk(env,id){
 const since=Date.now()-2*86400000;
 const r=await env.DB.prepare("SELECT COUNT(*) AS windows,COUNT(DISTINCT w.viewer_id) AS viewers,COALESCE(SUM(CASE WHEN w.viewer_id=v.owner THEN 1 ELSE 0 END),0) AS own FROM video_view_windows w JOIN videos v ON v.id=w.video_id WHERE v.owner=? AND v.format='short' AND w.window_start>=?").bind(id,since).first();
 const windows=Number(r.windows),viewers=Number(r.viewers),own=Number(r.own);
 const flags=[];if(windows>=20&&viewers>0&&windows/viewers>=8)flags.push('Concentração de reproduções repetidas');if(windows>=10&&own/windows>=.5)flags.push('Alta proporção de visualizações do próprio criador');
 return {windows,viewers,own,flags,note:'Amostra parcial das últimas 48 h; alertas para revisão manual, não prova de fraude.'};
}
async function creatorProgramApi(req,env,user){
 if(!user)return j({error:'Entre na sua conta.'},401);
 if(req.method==='GET'){
  const [eligibility,enrollment]=await Promise.all([creatorProgramEligibility(env,user.id),env.DB.prepare('SELECT status,created_at,updated_at,review_note,reviewed_at FROM creator_program_enrollments WHERE user_id=?').bind(user.id).first()]);
  return j({...CP_MODE,eligibility,enrollment:enrollment||null,readiness:programReadiness(eligibility,enrollment)});
 }
 if(req.method==='POST'){
  const profile=await profileOf(env,user.id);
  if(!profile||profile.status!=='active')return j({error:'Crie um perfil ativo antes da pré-inscrição.'},403);
  const data=await req.json();
  if(data.adult!==true||data.original!==true||data.noManipulation!==true||data.noPayment!==true)return j({error:'Confirme as declarações da pré-inscrição.'},400);
  if(!await rateAllow(env,user.id,'creator_program',8,3600))return rateDenied();
  const now=Date.now();
  const r=await env.DB.prepare("INSERT INTO creator_program_enrollments(user_id,status,acknowledged,created_at,updated_at) VALUES(?,'pending',1,?,?) ON CONFLICT(user_id) DO UPDATE SET status='pending',updated_at=excluded.updated_at,review_note='',reviewed_at=NULL WHERE creator_program_enrollments.status='withdrawn'").bind(user.id,now,now).run();
  if(!Number(r.meta?.changes??r.changes))return j({error:'Já existe uma pré-inscrição. Consulte seu status.'},409);
  return j({ok:true,status:'pending'},201);
 }
 if(req.method==='DELETE'){
  const r=await env.DB.prepare("UPDATE creator_program_enrollments SET status='withdrawn',updated_at=? WHERE user_id=? AND status IN ('pending','approved_pilot','declined')").bind(Date.now(),user.id).run();
  return Number(r.meta?.changes??r.changes)>0?j({ok:true}):j({error:'Não existe inscrição ativa.'},404);
 }
 return j({error:'Método indisponível.'},405);
}
async function creatorProgramAdmin(req,env,user,u){
 if(!isAdmin(req,env,user))return j({error:'Acesso restrito ao administrador.'},403);
 if(u.pathname==='/api/admin/creator-program'&&req.method==='GET'){
  const [rows,counts]=await Promise.all([env.DB.prepare("SELECT e.user_id,e.status,e.created_at,e.updated_at,e.review_note,e.reviewed_at,p.handle,p.display_name FROM creator_program_enrollments e LEFT JOIN profiles p ON p.user_id=e.user_id ORDER BY CASE WHEN e.status='pending' THEN 0 ELSE 1 END,e.updated_at DESC LIMIT 50").all(),env.DB.prepare('SELECT status,COUNT(*) AS n FROM creator_program_enrollments GROUP BY status').all()]);
  const items=[];for(const e of rows.results){const [eligibility,risk]=await Promise.all([creatorProgramEligibility(env,e.user_id),programRisk(env,e.user_id)]);items.push({...e,eligibility,risk});}
  const summary={pending:0,approved_pilot:0,declined:0,withdrawn:0};for(const row of counts.results)if(Object.hasOwn(summary,row.status))summary[row.status]=Number(row.n)||0;return j({...CP_MODE,items,summary});
 }
 if(u.pathname==='/api/admin/creator-program/review'&&req.method==='PUT'){
  const data=await req.json(),id=safe(data.user_id),status=data.status,reason=safe(data.reason).slice(0,500);
  if(!id||!reason||!['approved_pilot','declined'].includes(status))return j({error:'Informe decisão e justificativa.'},400);
  const old=await env.DB.prepare('SELECT status FROM creator_program_enrollments WHERE user_id=?').bind(id).first();
  if(!old||!['pending','approved_pilot'].includes(old.status)||old.status===status)return j({error:'Pré-inscrição indisponível para esta decisão.'},409);
  if(status==='approved_pilot'&&!(await creatorProgramEligibility(env,id)).eligible)return j({error:'Os critérios provisórios ainda não foram atingidos.'},409);
  // Review decisions must be manually justified; no financial effect.
  const now=Date.now();
  await env.DB.batch([
   env.DB.prepare('UPDATE creator_program_enrollments SET status=?,review_note=?,reviewed_at=?,updated_at=? WHERE user_id=? AND status=?').bind(status,reason,now,now,id,old.status),
   env.DB.prepare('INSERT INTO creator_program_reviews(id,user_id,admin_id,status,reason,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM creator_program_enrollments WHERE user_id=? AND status=? AND reviewed_at=?)').bind(crypto.randomUUID(),id,user.id,status,reason,now,id,status,now)
  ]);
  const reviewed=await env.DB.prepare('SELECT status,reviewed_at FROM creator_program_enrollments WHERE user_id=?').bind(id).first();
  if(reviewed?.status!==status||Number(reviewed.reviewed_at)!==now)return j({error:'A pré-inscrição mudou durante a revisão. Atualize o painel.'},409);
  return j({ok:true,status});
 }
 return j({error:'Rota não encontrada.'},404);
}

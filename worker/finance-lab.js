// Strictly fictional workflow. Never connects to providers, handles payment data,
// affects real campaigns or impressions, qualifies creators, or authorizes actual disbursements.
const LAB_MODE={mode:'fictional_training',currency:'BRL',real_billing:false,real_payouts:false,real_earnings:false,proposed_creator_share:70,proposed_platform_share:30};
const LAB_FIELDS='id,method,input_cents,payment_result,creator_cents,platform_cents,withdrawal_status,created_at,requested_at,reviewed_at,review_note';
const labChanges=r=>Number(r.meta?.changes??r.changes??0);
function labTotals(rows){
 const t={successful:0,declined:0,net_test:0,creator_test:0,platform_test:0,available_test:0,reserved_test:0,withdrawn_test:0,refused_test:0};
 for(const r of rows){
  if(r.payment_result==='simulated_decline'){t.declined++;continue;}
  t.successful++;t.net_test+=Number(r.input_cents);t.creator_test+=Number(r.creator_cents);t.platform_test+=Number(r.platform_cents);
  if(r.withdrawal_status==='requested_test')t.reserved_test+=Number(r.creator_cents);
  else if(r.withdrawal_status==='completed_test')t.withdrawn_test+=Number(r.creator_cents);
  else if(r.withdrawal_status==='refused_test')t.refused_test+=Number(r.creator_cents);
  else if(r.withdrawal_status==='not_requested')t.available_test+=Number(r.creator_cents);
 }return t;
}
async function financeLabApi(req,env,user,u){
 if(!user)return j({error:'Entre na conta.'},401);
 const p=u.pathname,m=req.method,admin=p.startsWith('/api/admin/finance-lab');
 if(admin&&!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);
 if(!admin&&(await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo para acessar o simulador.'},403);
 if(m==='GET'&&p==='/api/finance-lab'){
  const rows=(await env.DB.prepare('SELECT '+LAB_FIELDS+' FROM finance_lab_scenarios WHERE user_id=? ORDER BY created_at DESC,id LIMIT 100').bind(user.id).all()).results;
  return j({...LAB_MODE,items:rows,totals:labTotals(rows)});
 }
 if(m==='GET'&&p==='/api/admin/finance-lab'){
  const rows=(await env.DB.prepare('SELECT '+LAB_FIELDS+',user_id FROM finance_lab_scenarios ORDER BY CASE WHEN withdrawal_status=\'requested_test\' THEN 0 ELSE 1 END,created_at DESC,id LIMIT 400').all()).results;
  const ids=[...new Set(rows.map(r=>r.user_id))],names={};
  for(const id of ids){const p=await profileOf(env,id);names[id]=p?.handle||'Perfil indisponível';}
  return j({...LAB_MODE,items:rows.map(({user_id,...r})=>({...r,handle:names[user_id]})),totals:labTotals(rows),sample_limit:400});
 }
 if(m==='POST'&&p==='/api/finance-lab'){
  const b=await req.json(),c=b.net_cents,method=b.method,result=b.result,key=safe(b.key);
  if(b.ack!==true||!Number.isSafeInteger(c)||c<100||c>1000000||!['pix_test','card_test'].includes(method)||!['simulated_success','simulated_decline'].includes(result)||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(key))return j({error:'Informe um valor fictício entre R$ 1 e R$ 10.000, método e resultado de teste.'},400);
  const previous=await env.DB.prepare('SELECT id,method,input_cents,payment_result FROM finance_lab_scenarios WHERE user_id=? AND request_key=?').bind(user.id,key).first();
  if(previous){if(previous.method!==method||Number(previous.input_cents)!==c||previous.payment_result!==result)return j({error:'Chave de simulação já utilizada.'},409);return j({id:previous.id,duplicate:true,...LAB_MODE});}
  if(!await rateAllow(env,user.id,'finance_lab_create',5,3600))return rateDenied();
  const id=crypto.randomUUID(),creator=result==='simulated_success'?Math.round(c*70/100):0,platform=result==='simulated_success'?c-creator:0;
  const r=await env.DB.prepare("INSERT INTO finance_lab_scenarios(id,user_id,request_key,method,input_cents,payment_result,creator_cents,platform_cents,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM finance_lab_scenarios WHERE user_id=?)<20 ON CONFLICT(user_id,request_key) DO NOTHING").bind(id,user.id,key,method,c,result,creator,platform,Date.now(),user.id).run();
  if(!labChanges(r)){const existing=await env.DB.prepare('SELECT id,method,input_cents,payment_result FROM finance_lab_scenarios WHERE user_id=? AND request_key=?').bind(user.id,key).first();if(existing&&existing.method===method&&Number(existing.input_cents)===c&&existing.payment_result===result)return j({id:existing.id,duplicate:true,...LAB_MODE});return j({error:'Limite de 20 cenários por conta ou chave já utilizada.'},409);}
  return j({id,...LAB_MODE},201);
 }
 const request=p.match(/^\/api\/finance-lab\/([a-f0-9-]+)\/withdraw$/);
 if(m==='POST'&&request){
  const b=await req.json();
  if(b.ack!==true)return j({error:'Confirme que o saque é fictício.'},400);
  if(!await rateAllow(env,user.id,'finance_lab_withdraw',8,3600))return rateDenied();
  const r=await env.DB.prepare("UPDATE finance_lab_scenarios SET withdrawal_status='requested_test',requested_at=? WHERE id=? AND user_id=? AND payment_result='simulated_success' AND withdrawal_status='not_requested'").bind(Date.now(),request[1],user.id).run();
  return labChanges(r)?j({ok:true,...LAB_MODE}):j({error:'Cenário indisponível ou solicitação já registrada.'},409);
 }
 const review=p.match(/^\/api\/admin\/finance-lab\/([a-f0-9-]+)$/);
 if(m==='PUT'&&review){
  const b=await req.json(),reason=safe(b.reason),decision=b.decision;
  if(!['completed_test','refused_test'].includes(decision)||!reason||reason.length>300||b.ack!==true)return j({error:'Confirme a decisão fictícia e informe a justificativa.'},400);
  const r=await env.DB.prepare("UPDATE finance_lab_scenarios SET withdrawal_status=?,review_note=?,reviewed_at=?,reviewed_by=? WHERE id=? AND withdrawal_status='requested_test' AND payment_result='simulated_success'").bind(decision,reason,Date.now(),user.id,review[1]).run();
  return labChanges(r)?j({ok:true,...LAB_MODE}):j({error:'Solicitação não encontrada ou já revisada.'},409);
 }
 return j({error:'Rota não encontrada.'},404);
}

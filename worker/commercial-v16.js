const V16_COMMERCIAL_MODE=Object.freeze({mode:'simulation_only',currency:'BRL',real_billing:false,real_payouts:false,real_earnings:false,proposed_creator_share:70,proposed_platform_share:30});
const V16_UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const V16_FIELDS='id,kind,reference_id,gross_cents,fee_cents,creator_cents,platform_cents,created_at';
function v16Split(gross,fee){
 if(!Number.isSafeInteger(gross)||!Number.isSafeInteger(fee)||gross<100||gross>1000000||fee<0||fee>gross)return null;
 const net=gross-fee,creator=Math.floor((net*70+50)/100);return {gross_cents:gross,fee_cents:fee,net_cents:net,creator_cents:creator,platform_cents:net-creator};
}
function v16SameAmounts(a,b){return ['gross_cents','fee_cents','creator_cents','platform_cents'].every(k=>Number(a[k])===Number(b[k]));}
function v16Reconcile(rows,truncated=false){
 const byId=new Map(rows.map(x=>[x.id,x])),reversed=new Set(),totals={settlements:0,reversals:0,gross_cents:0,fee_cents:0,net_cents:0,creator_cents:0,platform_cents:0};
 let discrepancies=truncated?1:0;if(byId.size!==rows.length)discrepancies++;
 for(const r of rows){
  const calc=v16Split(Number(r.gross_cents),Number(r.fee_cents));
  if(!calc||!v16SameAmounts(r,calc)){discrepancies++;continue;}
  if(r.kind==='reversal_test'){const base=byId.get(r.reference_id);if(!base||base.kind!=='settlement_test'||reversed.has(r.reference_id)||!v16SameAmounts(base,r)){discrepancies++;continue;}reversed.add(r.reference_id);totals.reversals++;}
  else if(r.kind==='settlement_test'&&r.reference_id==null)totals.settlements++;
  else{discrepancies++;continue;}
  const sign=r.kind==='reversal_test'?-1:1;for(const k of ['gross_cents','fee_cents','net_cents','creator_cents','platform_cents'])totals[k]+=sign*calc[k];
 }
 if(totals.net_cents!==totals.creator_cents+totals.platform_cents||totals.net_cents!==totals.gross_cents-totals.fee_cents||totals.net_cents<0)discrepancies++;
 return {totals,discrepancies,complete:!truncated,reconciled:!discrepancies,reversed:[...reversed]};
}
function v16RiskFlags(row){
 const windows=Number(row.windows||0),viewers=Number(row.viewers||0),peak=Number(row.peak||0),own=Number(row.own||0),flags=[];
 if(own>0)flags.push('Registros próprios no histórico');
 if(windows>=20&&viewers>=1&&peak/windows>=.5)flags.push('Concentração de registros em uma conta');
 if(windows>=20&&viewers>=1&&windows/viewers>=8)flags.push('Muitos registros por conta');
 return {...row,windows,viewers,peak,own,flags};
}
// Administrative queue indicators only; never used to grant payment access.
async function v25Pipeline(env,now=Date.now()){
 const r=await env.DB.prepare("SELECT COUNT(*) AS enrolled,COUNT(*) FILTER(WHERE e.status='pending') AS pending,COUNT(*) FILTER(WHERE e.status='pending' AND e.updated_at<=?) AS pending_7d,COUNT(*) FILTER(WHERE e.status='approved_pilot' AND p.status='active') AS approved_active,COUNT(*) FILTER(WHERE e.status='approved_pilot' AND (p.status IS NULL OR p.status<>'active')) AS approved_inactive,COUNT(*) FILTER(WHERE e.status='declined') AS declined,COUNT(*) FILTER(WHERE e.status='withdrawn') AS withdrawn FROM creator_program_enrollments e LEFT JOIN profiles p ON p.user_id=e.user_id").bind(now-7*86400000).first();
 const counts=Object.fromEntries(['enrolled','pending','pending_7d','approved_active','approved_inactive','declined','withdrawn'].map(k=>[k,Number(r[k]||0)]));
 return {...counts,as_of:now,real_payouts:false};
}
function v41Readiness(operations,report,integrity){
 return {checks:[
 {label:'Criador aprovado no piloto',ready:Number(operations.approved_creators)>0},
 {label:'Campanha aprovada para teste',ready:Number(operations.approved_campaigns)>0},
 {label:'Impressão e clique de teste registrados',ready:Number(operations.test_impressions)>0&&Number(operations.test_clicks)>0},
 {label:'Conciliação fictícia com lançamentos',ready:report.reconciled&&report.totals.settlements>0},
 {label:'Contadores sem divergência na amostra',ready:Number(integrity.examined)>0&&Number(integrity.differences)===0}
 ],commercial_enabled:false};
}
async function v16CommercialSnapshot(env){
 const day=Math.floor(Date.now()/86400000)*86400000;
 const [journal,operations,risk,integrity,pipeline]=await Promise.all([
  env.DB.prepare('SELECT '+V16_FIELDS+' FROM commercial_test_journal ORDER BY created_at DESC,id LIMIT 1001').all(),
  env.DB.prepare("SELECT (SELECT COUNT(*) FROM creator_program_enrollments WHERE status='pending') AS pending_creators,(SELECT COUNT(*) FROM creator_program_enrollments WHERE status='approved_pilot') AS approved_creators,(SELECT COUNT(*) FROM ads_campaigns) AS test_campaigns,(SELECT COUNT(*) FROM ads_campaigns WHERE status='approved_test') AS approved_campaigns,(SELECT COUNT(*) FROM ads_events WHERE event='impression') AS test_impressions,(SELECT COUNT(*) FROM ads_events WHERE event='click') AS test_clicks,(SELECT COUNT(*) FROM finance_lab_scenarios) AS lab_scenarios,(SELECT COUNT(*) FROM mp_sandbox_orders) AS sandbox_orders").first(),
  env.DB.prepare(`WITH viewer_counts AS (SELECT v.owner,w.viewer_id,COUNT(*) AS n FROM video_view_windows w JOIN videos v ON v.id=w.video_id JOIN creator_program_enrollments e ON e.user_id=v.owner AND e.status IN ('pending','approved_pilot') WHERE v.format='short' AND v.moderation_status='published' AND w.window_start>=? AND w.window_start<=? GROUP BY v.owner,w.viewer_id)
 SELECT p.handle,e.status,SUM(c.n) AS windows,COUNT(*) AS viewers,MAX(c.n) AS peak,SUM(CASE WHEN c.viewer_id=c.owner THEN c.n ELSE 0 END) AS own
 FROM viewer_counts c JOIN profiles p ON p.user_id=c.owner AND p.status='active' JOIN creator_program_enrollments e ON e.user_id=c.owner GROUP BY p.handle,e.status ORDER BY SUM(c.n) DESC LIMIT 50`).bind(day-86400000,day).all(),
  env.DB.prepare("SELECT COUNT(*) AS examined,COALESCE(SUM(CASE WHEN v.views<>COALESCE(d.n,0) THEN 1 ELSE 0 END),0) AS differences FROM videos v LEFT JOIN (SELECT video_id,SUM(views) n FROM video_daily_views GROUP BY video_id) d ON d.video_id=v.id WHERE v.format='short'").first(),v25Pipeline(env)
 ]);
 const rows=journal.results.slice(0,1000),report=v16Reconcile(rows,journal.results.length>1000);
 const risks=risk.results.map(v16RiskFlags);
 return {...V16_COMMERCIAL_MODE,operations,report,integrity,risks,pipeline,readiness:v41Readiness(operations,report,integrity),window:'Dia UTC atual e anterior; amostra de até 50 criadores com registros; alertas para revisão humana, não prova de fraude ou legitimidade comercial.',items:rows};
}
async function v16CommercialApi(req,env,user,u){
 if(!isAdmin(req,env,user))return j({error:'Acesso restrito ao administrador.'},403);
 const path=u.pathname,method=req.method;
 if(method==='GET'&&path==='/api/admin/commercial')return j(await v16CommercialSnapshot(env));
 if(method!=='POST'||!['/api/admin/commercial/settle','/api/admin/commercial/reverse'].includes(path))return j({error:'Rota ou método indisponível.'},405);
 let b;try{b=await req.json()}catch{return j({error:'Dados inválidos.'},400)}
 if(b?.ack!==true||typeof b.id!=='string'||!V16_UUID.test(b.id))return j({error:'Confirme que o lançamento é exclusivamente fictício.'},400);
 const settlement=path.endsWith('/settle');let values=null;
 if(settlement){values=v16Split(b.gross_cents,b.fee_cents);if(!values)return j({error:'Informe valores fictícios válidos: bruto de R$ 1 a R$ 10.000 e taxas de até o valor bruto.'},400);}
 else if(typeof b.reference_id!=='string'||!V16_UUID.test(b.reference_id)||b.reference_id===b.id)return j({error:'Referência de teste inválida.'},400);
 const existing=()=>env.DB.prepare('SELECT '+V16_FIELDS+' FROM commercial_test_journal WHERE id=?').bind(b.id).first();
 const same=row=>row&&(settlement?row.kind==='settlement_test'&&v16SameAmounts(row,values):row.kind==='reversal_test'&&row.reference_id===b.reference_id);
 const previous=await existing();if(previous)return same(previous)?j({ok:true,duplicate:true,id:previous.id,...V16_COMMERCIAL_MODE}):j({error:'Identificador de teste já utilizado.'},409);
 if(!await rateAllow(env,user.id,'commercial_test',20,3600))return rateDenied();
 if(settlement){
  await env.DB.prepare("INSERT INTO commercial_test_journal(id,kind,gross_cents,fee_cents,creator_cents,platform_cents,actor_id,created_at) SELECT ?,'settlement_test',?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM commercial_test_journal WHERE kind='settlement_test')<500 ON CONFLICT DO NOTHING").bind(b.id,values.gross_cents,values.fee_cents,values.creator_cents,values.platform_cents,user.id,Date.now()).run();
 }else{
  await env.DB.prepare("INSERT INTO commercial_test_journal(id,kind,reference_id,gross_cents,fee_cents,creator_cents,platform_cents,actor_id,created_at) SELECT ?,'reversal_test',id,gross_cents,fee_cents,creator_cents,platform_cents,?,? FROM commercial_test_journal WHERE id=? AND kind='settlement_test' ON CONFLICT DO NOTHING").bind(b.id,user.id,Date.now(),b.reference_id).run();
 }
 const saved=await existing();return same(saved)?j({ok:true,id:b.id,...V16_COMMERCIAL_MODE},201):j({error:settlement?'Limite de lançamentos de teste ou identificador indisponível.':'Lançamento não encontrado ou já estornado.'},409);
}

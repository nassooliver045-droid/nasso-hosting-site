// Internal beta only: no billing, external links, money movement, or use of personal targeting.
const ADS_MODE={mode:'test_only',billing_enabled:false,payouts_enabled:false,currency:'BRL'};
const adsCount=(r)=>Number(r.meta?.changes??r.changes??0);
const adsStats="SELECT c.*, (SELECT COUNT(*) FROM ads_events e WHERE e.campaign_id=c.id AND e.event='impression') AS impressions, (SELECT COUNT(*) FROM ads_events e WHERE e.campaign_id=c.id AND e.event='click') AS clicks FROM ads_campaigns c";
async function adsApi(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const p=u.pathname,m=req.method,admin=p.startsWith('/api/admin/ads');
 if(admin&&!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);
 if(!admin&&(await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo para participar do piloto.'},403);
 if(m==='GET'&&p==='/api/ads') {
  const rows=await env.DB.prepare(adsStats+' WHERE c.owner_id=? ORDER BY c.created_at DESC LIMIT 20').bind(user.id).all();
  return j({...ADS_MODE,categories:['Todos',...cats],items:rows.results.map(({reviewed_by,...r})=>r)});
 }
 if(m==='GET'&&p==='/api/admin/ads'){
  const rows=await env.DB.prepare(adsStats+" ORDER BY CASE WHEN c.status='pending' THEN 0 ELSE 1 END,c.updated_at DESC LIMIT 100").all();
  return j({...ADS_MODE,items:rows.results});
 }
 if(m==='POST'&&p==='/api/ads'){
  const b=await req.json(),title=safe(b.title),summary=safe(b.summary),details=safe(b.details),category=safe(b.category),budget=b.budget_cents;
  if(title.length<3||title.length>60||summary.length<5||summary.length>150||details.length<5||details.length>500||!['Todos',...cats].includes(category)||!Number.isSafeInteger(budget)||budget<100||budget>1000000||b.testOnly!==true)return j({error:'Confira os campos e confirme o modo de teste.'},400);
  if(!await rateAllow(env,user.id,'ads_create',5,3600))return rateDenied();
  const now=Date.now(),id=crypto.randomUUID();
  const r=await env.DB.prepare("INSERT INTO ads_campaigns(id,owner_id,title,summary,details,category,budget_cents,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM ads_campaigns WHERE owner_id=?)<20").bind(id,user.id,title,summary,details,category,budget,now,now,user.id).run();
  return adsCount(r)?j({id,status:'pending'},201):j({error:'Limite de 20 campanhas do piloto atingido.'},409);
 }
 const pause=p.match(/^\/api\/ads\/([a-f0-9-]+)\/pause$/);
 if(m==='POST'&&pause){
  const r=await env.DB.prepare("UPDATE ads_campaigns SET status='paused',updated_at=? WHERE id=? AND owner_id=? AND status IN ('pending','approved_test')").bind(Date.now(),pause[1],user.id).run();
  return adsCount(r)?j({ok:true}):j({error:'Campanha indisponível.'},404);
 }
 const review=p.match(/^\/api\/admin\/ads\/([a-f0-9-]+)$/);
 if(m==='PUT'&&review){
  const b=await req.json(),reason=safe(b.reason),status=b.status;
  if(!['approved_test','rejected','paused'].includes(status)||!reason||reason.length>300)return j({error:'Informe uma decisão e justificativa.'},400);
  const expected=status==='approved_test'?'pending':status==='paused'?'approved_test':'pending';
  const r=await env.DB.prepare("UPDATE ads_campaigns SET status=?,review_note=?,reviewed_by=?,updated_at=? WHERE id=? AND status=?").bind(status,reason,user.id,Date.now(),review[1],expected).run();
  return adsCount(r)?j({ok:true}):j({error:'Campanha já revisada ou indisponível.'},409);
 }
 // Contextual targeting only, based on selected feed category, not viewing history.
 if(m==='GET'&&p==='/api/ads/placement'){
  const category=u.searchParams.get('category')||'Todos',day=new Date().toISOString().slice(0,10);
  if(!['Todos',...cats].includes(category))return j({error:'Categoria inválida.'},400);
  const item=await env.DB.prepare("SELECT c.id,c.title,c.summary,c.details,c.category FROM ads_campaigns c JOIN profiles p ON p.user_id=c.owner_id WHERE c.status='approved_test' AND p.status='active' AND c.owner_id<>? AND (c.category='Todos' OR c.category=?) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=c.owner_id) OR (b.blocker_id=c.owner_id AND b.blocked_id=?)) AND NOT EXISTS(SELECT 1 FROM ads_events e WHERE e.campaign_id=c.id AND e.user_id=? AND e.day=? AND e.event='impression') ORDER BY c.created_at LIMIT 1").bind(user.id,category,user.id,user.id,user.id,day).first();
  return j({item:item||null,...ADS_MODE});
 }
 const event=p.match(/^\/api\/ads\/([a-f0-9-]+)\/event$/);
 if(m==='POST'&&event){
  const b=await req.json(),kind=b.event,category=b.category,day=new Date().toISOString().slice(0,10);
  if(!['impression','click'].includes(kind)||!['Todos',...cats].includes(category))return j({error:'Evento inválido.'},400);
  if(!await rateAllow(env,user.id,'ads_events',60,60))return rateDenied();
  const campaign=await env.DB.prepare("SELECT c.id FROM ads_campaigns c JOIN profiles p ON p.user_id=c.owner_id WHERE c.id=? AND c.status='approved_test' AND p.status='active' AND c.owner_id<>? AND (c.category='Todos' OR c.category=?) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=c.owner_id) OR (b.blocker_id=c.owner_id AND b.blocked_id=?))").bind(event[1],user.id,category,user.id,user.id).first();
  if(!campaign)return j({error:'Anúncio indisponível.'},404);
  if(kind==='click'&&!await env.DB.prepare("SELECT 1 FROM ads_events WHERE campaign_id=? AND user_id=? AND day=? AND event='impression'").bind(event[1],user.id,day).first())return j({error:'Impressão ainda não registrada.'},409);
  const r=await env.DB.prepare("INSERT INTO ads_events(campaign_id,user_id,day,event) VALUES(?,?,?,?) ON CONFLICT(campaign_id,user_id,day,event) DO NOTHING").bind(event[1],user.id,day,kind).run();
  return j({ok:true,recorded:!!adsCount(r)});
 }
 return j({error:'Rota não encontrada.'},404);
}

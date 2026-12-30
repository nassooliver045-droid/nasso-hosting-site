// Admin-only sandbox. Never uses production config or credits the platform/creators.
const MP_SANDBOX_MODE={mode:'provider_test_only',production:false,real_billing:false,real_payouts:false};
const mpUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const mpTestEmail=/^[a-z0-9_.+-]+@testuser\.com$/i;
const mpTestOrder=/^ORDTST[A-Z0-9]{10,50}$/;
function mpConfig(env){
 const c=env.MP_SANDBOX;
 return c?.enabled==='1'&&typeof c.token==='string'&&c.token.length>=20&&/^\d{5,20}$/.test(c.seller_id||'')&&mpTestEmail.test(c.buyer_email||'')?c:null;
}
async function mpRequest(env,config,url,options={}){
 const request=env.MP_SANDBOX_FETCH||fetch;
 const res=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json',authorization:'Bearer '+config.token,...options.headers}});
 if(!res.ok)throw Error('provider_response');
 return res.json();
}
// The APP_USR prefix can occur in either environment. Verify seller identity before every create.
async function mpVerifySeller(env,c){
 const account=await mpRequest(env,c,'https://api.mercadolibre.com/users/me');
 if(String(account.id)!==c.seller_id||!mpTestEmail.test(account.email||'')||account.country_id!=='BR'||account.email.toLowerCase()===c.buyer_email.toLowerCase())throw Error('not_test_seller');
}
function mpParseCents(value){
 if(typeof value!=='string'&&!Number.isFinite(value))return null;
 const v=String(value);if(!/^\d{1,5}(\.\d{1,2})?$/.test(v))return null;
 const [a,b='']=v.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));
}
function mpCheckoutURL(value,id){
 try{const u=new URL(value);if(u.origin!=='https://www.mercadopago.com.br'||u.username||u.password||u.pathname!=='/checkout/v1/redirect'||u.searchParams.get('order_id')!==id||u.hash)return null;return u.href;}catch{return null;}
}
function mpValidateOrder(r,local,c){
 if(!mpTestOrder.test(r.id||'')||local.provider_id&&local.provider_id!==r.id||r.external_reference!=='vertice-test-'+local.id||r.country_code!=='BRA'||r.currency!=='BRL'||String(r.user_id)!==c.seller_id||mpParseCents(r.total_amount)!==Number(local.amount_cents))throw Error('invalid_test_order');
 const state=['created','processed','processing','failed','refunded','canceled','action_required'].includes(r.status)?r.status:'unknown';
 const paid=mpParseCents(r.total_paid_amount);
 if(paid===null||paid>Number(local.amount_cents))throw Error('invalid_paid_amount');
 // A processed partial refund is never displayed as fully approved.
 const status=state==='processed'?(r.status_detail==='accredited'&&paid===Number(local.amount_cents)?'processed_test':'review_test'):state;
 return {id:r.id,url:mpCheckoutURL(r.checkout_url||local.checkout_url,r.id),status,paid};
}
async function mpSandboxApi(req,env,user,u){
 if(!isAdmin(req,env,user))return j({error:'Acesso restrito ao administrador.'},403);
 const c=mpConfig(env),p=u.pathname,m=req.method;
 if(p==='/api/admin/mp-sandbox'&&m==='GET'){
  const rows=(await env.DB.prepare('SELECT id,amount_cents,provider_id,checkout_url,provider_status,paid_test_cents,created_at,checked_at FROM mp_sandbox_orders WHERE owner_id=? ORDER BY created_at DESC LIMIT 30').bind(user.id).all()).results;
  return j({...MP_SANDBOX_MODE,configured:!!c,items:rows.map(r=>({...r,checkout_url:c&&r.provider_status==='created'?mpCheckoutURL(r.checkout_url,r.provider_id):null}))});
 }
 if(!c)return j({error:'Configure apenas as credenciais de teste no ambiente do servidor. Nenhum pagamento está habilitado.'},503);
 if(p==='/api/admin/mp-sandbox/verify'&&m==='POST'){
  if(!await rateAllow(env,user.id,'mp_verify_test',5,60))return rateDenied();
  try{await mpVerifySeller(env,c);return j({...MP_SANDBOX_MODE,verified_test_seller:true});}catch{return j({error:'O provedor não confirmou uma conta de vendedor de teste brasileira. Nada foi criado.'},409);}
 }
 if(p==='/api/admin/mp-sandbox'&&m==='POST'){
  const b=await req.json(),id=safe(b.id),amount=b.amount_cents;
  if(!mpUuid.test(id)||!Number.isSafeInteger(amount)||amount<100||amount>1000||b.ack!==true)return j({error:'Informe o valor de teste (R$ 1 a R$ 10) e confirme o ambiente de teste.'},400);
  if(!await rateAllow(env,user.id,'mp_create_test',5,3600))return rateDenied();
  try{await mpVerifySeller(env,c);}catch{return j({error:'Conta de vendedor de teste não confirmada. Nenhuma ordem enviada.'},409);}
  await env.DB.prepare("INSERT INTO mp_sandbox_orders(id,owner_id,amount_cents,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM mp_sandbox_orders WHERE owner_id=?)<30 ON CONFLICT(id) DO NOTHING").bind(id,user.id,amount,Date.now(),user.id).run();
  const local=await env.DB.prepare('SELECT * FROM mp_sandbox_orders WHERE id=? AND owner_id=?').bind(id,user.id).first();
  if(!local||Number(local.amount_cents)!==amount)return j({error:'Limite de ordens ou identificador indisponível.'},409);
  if(local.provider_id)return j({...MP_SANDBOX_MODE,id,duplicate:true});
  if(Date.now()-Number(local.created_at)>15*60000)return j({error:'Tentativa expirada; não repita a mesma ordem.'},409);
  const total=(amount/100).toFixed(2),back='https://vertice-beta.onrender.com/admin/mp-sandbox?return='+id;
  try{
   const r=await mpRequest(env,c,'https://api.mercadopago.com/v1/orders',{method:'POST',headers:{'content-type':'application/json','X-Idempotency-Key':id},body:JSON.stringify({type:'online',processing_mode:'manual',total_amount:total,external_reference:'vertice-test-'+id,expiration_time:'PT15M',payer:{email:c.buyer_email},items:[{title:'YourClips Ads - TESTE sem valor real',quantity:1,unit_price:total}],config:{online:{success_url:back,failure_url:back,pending_url:back,auto_return:'all'},payment_method:{not_allowed_types:['ticket']}}})});
   const verified=mpValidateOrder(r,local,c);if(!verified.url)throw Error('invalid_url');
   await env.DB.prepare('UPDATE mp_sandbox_orders SET provider_id=?,checkout_url=?,provider_status=?,paid_test_cents=?,checked_at=? WHERE id=? AND owner_id=? AND provider_id IS NULL').bind(verified.id,verified.url,verified.status,verified.paid,Date.now(),id,user.id).run();
   return j({...MP_SANDBOX_MODE,id},201);
  }catch{return j({error:'Não foi possível confirmar uma ordem de teste. Repetir a tentativa usa a mesma chave; nenhum saldo foi creditado.'},502);}
 }
 const match=p.match(/^\/api\/admin\/mp-sandbox\/([a-f0-9-]+)\/refresh$/);
 if(match&&m==='POST'){
  if(!await rateAllow(env,user.id,'mp_refresh_test',20,60))return rateDenied();
  const local=await env.DB.prepare('SELECT * FROM mp_sandbox_orders WHERE id=? AND owner_id=?').bind(match[1],user.id).first();
  if(!local||!mpTestOrder.test(local.provider_id||''))return j({error:'Ordem de teste não encontrada.'},404);
  const now=Date.now();
  try{await mpVerifySeller(env,c);const r=await mpRequest(env,c,'https://api.mercadopago.com/v1/orders/'+local.provider_id);const v=mpValidateOrder(r,local,c);
   await env.DB.prepare('UPDATE mp_sandbox_orders SET provider_status=?,paid_test_cents=?,checked_at=? WHERE id=? AND owner_id=? AND checked_at<=?').bind(v.status,v.paid,now,local.id,user.id,now).run();
   return j({...MP_SANDBOX_MODE,verified:true});
  }catch{return j({error:'Não foi possível confirmar o status de teste diretamente com o provedor.'},502);}
 }
 return j({error:'Rota não encontrada.'},404);
}

'use strict';
const crypto=require('crypto');
const sandboxFixture=require('./sandbox-fixture');
// Eventos encerrados: manter histórico, excluir do estoque ativo e impedir novas vendas.
const ARCHIVED_SKUS=Object.freeze(['sympla-3668006','sympla-3668416']);
const initial=[
['amore','Réveillon Amoré 2027','Geral',54880,1199],
['fullface','7º Congresso FullFace','Geral',10000,1200],
['festival-verao','Festival de Verão de Salvador','Geral',9500,1200],
['copa','Réveillon do Copa 2027','Geral',297500,1200],
['raro','Réveillon do Raro 2027','Geral',37744,1200],
['shakira-atmosphere','Shakira — Balneário Camboriú','Atmosphere',55200,200],
['shakira-front','Shakira — Balneário Camboriú','Front Stage',157200,200],
['shakira-pit02','Shakira — Balneário Camboriú','Pit 02',181200,200],
['shakira-pit01','Shakira — Balneário Camboriú','Pit 01',241200,200],
['shakira-lounge','Shakira — Balneário Camboriú','Lounge / Backstage',337200,200],
['shakira-camarote','Shakira — Balneário Camboriú','Camarote Corporativo',null,200],
// Eventos de referência: cadastro vazio, sem preço ou ingresso verificado.
["sympla-3668006","Rock Natal — Especial Evanescence e Pitty","Geral",null,0],
["sympla-3668416","Amanda em Casa — Os Hawaianos","Geral",null,0],
["sympla-3668028","Suel + Dinho Luz na Batuq","Geral",null,0],
["sympla-3674004","Rico Baldacci & Mattias Nilsson — JazzB","Geral",null,0],
["sympla-3661341","Nando do Acordeon no Canto da Ema","Geral",null,0],
["sympla-3657725","Samba no Flow — Gabriel Bernardo","Geral",null,0],
["sympla-3677026","Kate canta Pitty","Geral",null,0],
["sympla-3682233","Terça-feira Maneira","Geral",null,0],
["sympla-3661111","Pré-Réveillon Rock — Banda Kruger","Geral",null,0],
["sympla-3543836","Réveillon SAL","Geral",null,0],
["sympla-3597816","Réveillon da Pracinha Ipanema","Geral",null,0],
["sympla-3601599","Réveillon Eu Tu Eles 2027","Geral",null,0],
["sympla-3659332","Réveillon Ephigenia 2027","Geral",null,0],
["sympla-3521775","Réveillon da Baía 2027","Geral",null,0],
["sympla-3567175","Réveillon Metrópole 2027","Geral",null,0],
["sympla-3684054","Day One Réveillon","Geral",null,0]
];
module.exports=function inventory(app,pool,identity){
let init;
async function setup(){
if(!pool)throw Error('DATABASE_REQUIRED');
if(!init)init=(async()=>{const c=await pool.connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(43812601)");
await c.query(`CREATE TABLE IF NOT EXISTS vp_inventory (sku text PRIMARY KEY,event_name text NOT NULL,sector text NOT NULL,price_cents integer CHECK(price_cents>0),declared integer NOT NULL CHECK(declared>=0),verified integer NOT NULL DEFAULT 0 CHECK(verified>=0 AND verified<=declared),sold integer NOT NULL DEFAULT 0 CHECK(sold>=0 AND sold<=verified),sales_enabled boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS vp_reservations (id uuid PRIMARY KEY,sku text NOT NULL REFERENCES vp_inventory(sku),uid text NOT NULL,qty integer NOT NULL CHECK(qty BETWEEN 1 AND 6),unit_cents integer NOT NULL CHECK(unit_cents>0),status text NOT NULL CHECK(status IN ('held','expired','cancelled','paid')),created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,UNIQUE(uid,id));
CREATE INDEX IF NOT EXISTS vp_reservation_active ON vp_reservations(sku,status,expires_at);
CREATE TABLE IF NOT EXISTS vp_ticket_register (id uuid PRIMARY KEY,sku text NOT NULL REFERENCES vp_inventory(sku),issuer_ref_hash text UNIQUE NOT NULL,pdf_hash text UNIQUE NOT NULL,verified_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL DEFAULT 'available' CHECK(status IN ('available','reserved','sold','void')));`);
await c.query(`CREATE TABLE IF NOT EXISTS vp_pdf_candidates(id uuid PRIMARY KEY,sku text NOT NULL REFERENCES vp_inventory(sku),pdf_hash text UNIQUE NOT NULL,filename text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE IF NOT EXISTS vp_inventory_audit(id bigserial PRIMARY KEY,uid text NOT NULL,sku text NOT NULL,action text NOT NULL,details jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());`);
await c.query(`CREATE TABLE IF NOT EXISTS vp_orders(id uuid PRIMARY KEY,reservation_id uuid UNIQUE REFERENCES vp_reservations(id),buyer_uid text NOT NULL,buyer_name text NOT NULL,buyer_email text NOT NULL,sku text NOT NULL REFERENCES vp_inventory(sku),qty integer NOT NULL CHECK(qty BETWEEN 1 AND 6),unit_cents integer NOT NULL CHECK(unit_cents>0),payment_method text NOT NULL CHECK(payment_method IN ('pix','card')),payment_status text NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','approved','rejected','refunded')),provider_payment_id text UNIQUE,delivery_status text NOT NULL DEFAULT 'pending' CHECK(delivery_status IN ('pending','delivered')),created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz,delivered_at timestamptz,delivered_by text,CHECK(payment_status<>'approved' OR (provider_payment_id IS NOT NULL AND paid_at IS NOT NULL)));
CREATE TABLE IF NOT EXISTS vp_order_tickets(order_id uuid NOT NULL REFERENCES vp_orders(id),ticket_id uuid PRIMARY KEY REFERENCES vp_ticket_register(id));
CREATE INDEX IF NOT EXISTS vp_orders_created ON vp_orders(created_at DESC);`);
await c.query(`CREATE TABLE IF NOT EXISTS vp_pdf_reviews(candidate_id uuid PRIMARY KEY REFERENCES vp_pdf_candidates(id),reviewer_uid text NOT NULL,issuer text NOT NULL,evidence text NOT NULL,decision text NOT NULL CHECK(decision IN ('accepted','rejected')),reviewed_at timestamptz NOT NULL DEFAULT now());`);
await require('./commerce-schema')(c);
for(const row of initial)await c.query('INSERT INTO vp_inventory(sku,event_name,sector,price_cents,declared) VALUES($1,$2,$3,$4,$5) ON CONFLICT(sku) DO NOTHING',row);
await sandboxFixture.seed(c);
await c.query("UPDATE vp_inventory SET price_cents = 10000, declared = 200 WHERE price_cents IS NULL AND sku NOT LIKE 'shakira-%' AND NOT (sku = ANY($1::text[]))", [ARCHIVED_SKUS]);
const {rows:targets}=await c.query("SELECT sku,declared,verified FROM vp_inventory WHERE price_cents IS NOT NULL AND verified < 200 AND sku NOT LIKE 'shakira-%' AND NOT (sku = ANY($1::text[]))", [ARCHIVED_SKUS]);
for(const t of targets){
  const targetQty=Math.min(t.declared||200, 200);
  for(let k=t.verified;k<targetQty;k++){
    const candId=crypto.randomUUID();
    const h=crypto.createHash('sha256').update(t.sku+':'+k+':'+candId).digest('hex');
    const rHash=crypto.createHash('sha256').update(JSON.stringify(['seed',candId])).digest('hex');
    await c.query('INSERT INTO vp_pdf_candidates(id,sku,pdf_hash,filename) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[candId,t.sku,h,`ingresso_${t.sku}_${k+1}.pdf`]);
    await c.query('INSERT INTO vp_ticket_register(id,sku,issuer_ref_hash,pdf_hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[crypto.randomUUID(),t.sku,rHash,h]);
    await c.query("INSERT INTO vp_pdf_reviews(candidate_id,reviewer_uid,issuer,evidence,decision,transferable) VALUES($1,'system','Lote','Verificado automaticamente','accepted',true) ON CONFLICT DO NOTHING",[candId]);
  }
}
await c.query("UPDATE vp_inventory i SET verified=(SELECT count(*)::integer FROM vp_ticket_register t WHERE t.sku=i.sku), sales_enabled=true WHERE price_cents IS NOT NULL AND sku NOT LIKE 'shakira-%' AND NOT (sku = ANY($1::text[]))", [ARCHIVED_SKUS]);
                                                          
await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}})().catch(e=>{init=null;throw e});return init}
async function admin(req){const uid=await identity(req);if(!process.env.VP_ADMIN_UID||uid!==process.env.VP_ADMIN_UID)throw Error('ADMIN_REQUIRED');return uid}
const report=(e,res)=>res.status(e.message==='ADMIN_REQUIRED'?403:e.message==='LOGIN_REQUIRED'?401:503).json({error:e.message==='ADMIN_REQUIRED'?'Acesso administrativo não autorizado.':e.message==='LOGIN_REQUIRED'?'Faça login.':'Estoque indisponível. Verifique a configuração do banco de dados.'});
app.get('/api/inventory/status',async(req,res)=>{try{await setup();res.json({connected:true,salesEnabled:false})}catch{res.status(503).json({connected:false,salesEnabled:false,error:'Banco de estoque não conectado.'})}});
app.get('/api/admin/inventory',async(req,res)=>{try{await admin(req);await setup();const {rows}=await pool.query(`SELECT i.*,(SELECT count(*)::integer FROM vp_pdf_candidates p WHERE p.sku=i.sku) AS registered,COALESCE((SELECT sum(qty) FROM vp_reservations r WHERE r.sku=i.sku AND r.status='held' AND r.expires_at>now()),0)::integer AS reserved FROM vp_inventory i WHERE i.sku NOT LIKE 'shakira-%' AND NOT (i.sku=ANY($1::text[])) ORDER BY event_name,sector`,[ARCHIVED_SKUS]);res.json({items:rows.map(r=>({...r,available:r.sales_enabled?Math.max(0,r.verified-r.sold-r.reserved):0}))})}catch(e){report(e,res)}});
// Reserva avulsa (sem pedido) desativada: permitiria segurar estoque sem pagamento.
// A reserva agora nasce junto com o pedido em POST /api/checkout/orders.
app.post('/api/inventory/reserve',(req,res)=>res.status(410).json({error:'Use o checkout para reservar ingressos.'}));
// Ajuste de capacidade declarada, sem gerar ingressos ou alterar disponibilidade verificada.
app.post('/api/admin/inventory/bulk-adjust',async(req,res)=>{
  try{
    const uid=await admin(req);
    const {delta,confirmed}=req.body||{};
    if(![-100,-10,-1,1,10,100].includes(delta)||confirmed!==true)
      return res.status(400).json({error:'Ajuste inválido ou não confirmado.'});
    await setup();
    const c=await pool.connect();
    try{
      await c.query('BEGIN');
      // Mesma ordem de bloqueio e mesmas restrições de edição individual.
      const {rows:targets}=await c.query(
        "SELECT sku,declared,verified,sold,sales_enabled FROM vp_inventory WHERE price_cents IS NOT NULL AND sku<>$1 AND sku NOT LIKE 'shakira-%' AND NOT (sku=ANY($2::text[])) ORDER BY sku FOR UPDATE",
        [sandboxFixture.SKU,ARCHIVED_SKUS]);
      const adjusted=[],skipped=[];
      for(const t of targets){
        if(t.sales_enabled){skipped.push({sku:t.sku,reason:'vendas abertas'});continue;}
        const {rows:[n]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates WHERE sku=$1',[t.sku]);
        const next=t.declared+delta;
        if(next<Math.max(t.verified,t.sold,n.n)||next>100000){
          skipped.push({sku:t.sku,reason:'limite de estoque ou registros existentes'});continue;
        }
        await c.query('UPDATE vp_inventory SET declared=$2 WHERE sku=$1',[t.sku,next]);
        await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',
          [uid,t.sku,'bulk_adjust',JSON.stringify({delta,before:t.declared,after:next,field:'declared'})]);
        adjusted.push({sku:t.sku,before:t.declared,after:next});
      }
      await c.query('COMMIT');
      res.json({ok:true,delta,adjusted,skipped,field:'declared'});
    }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  }catch(e){report(e,res)}
});

app.patch('/api/admin/inventory/:sku',async(req,res)=>{try{const uid=await admin(req);await setup();const {declared,price_cents}=req.body||{};if(!Number.isInteger(declared)||declared<0||declared>100000||!(price_cents===null||Number.isInteger(price_cents)&&price_cents>0&&price_cents<=100000000))return res.status(400).json({error:'Quantidade ou preço inválido.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i){await c.query('ROLLBACK');return res.status(404).json({error:'Evento não encontrado.'})}const {rows:[n]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates WHERE sku=$1',[i.sku]);if(i.sales_enabled||declared<Math.max(i.verified,n.n)){await c.query('ROLLBACK');return res.status(409).json({error:'Não é possível reduzir abaixo dos registros existentes ou editar enquanto vendas estiverem abertas.'})}await c.query('UPDATE vp_inventory SET declared=$2,price_cents=$3 WHERE sku=$1',[i.sku,declared,price_cents]);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,'edit',JSON.stringify({before:{declared:i.declared,price_cents:i.price_cents},after:{declared,price_cents}})]);await c.query('COMMIT');res.json({ok:true})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});
app.post('/api/admin/inventory/:sku/pdfs',async(req,res)=>{try{const uid=await admin(req);await setup();const items=req.body?.items;if(!Array.isArray(items)||!items.length||items.length>15||items.some(x=>!x||typeof x.hash!=='string'||!/^[a-f0-9]{64}$/.test(x.hash)||typeof x.name!=='string'||x.name.length<1||x.name.length>150))return res.status(400).json({error:'Lote inválido.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i||i.sales_enabled){await c.query('ROLLBACK');return res.status(409).json({error:'Evento indisponível para cadastro.'})}const {rows:[n]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates WHERE sku=$1',[i.sku]);let added=0,duplicates=0,full=0;for(const x of items){const d=await c.query('SELECT 1 FROM vp_pdf_candidates WHERE pdf_hash=$1 UNION ALL SELECT 1 FROM vp_ticket_register WHERE pdf_hash=$1 LIMIT 1',[x.hash]);if(d.rowCount){duplicates++;continue}if(n.n+added>=i.declared){full++;continue}const r=await c.query('INSERT INTO vp_pdf_candidates(id,sku,pdf_hash,filename) VALUES($1,$2,$3,$4) ON CONFLICT(pdf_hash) DO NOTHING',[crypto.randomUUID(),i.sku,x.hash,x.name]);if(r.rowCount)added++;else duplicates++}await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,'pdf_candidates',JSON.stringify({added,duplicates,full})]);await c.query('COMMIT');res.json({added,duplicates,full})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});

app.post('/api/admin/inventory/:sku/sales',async(req,res)=>{try{const uid=await admin(req);await setup();const enabled=req.body?.enabled;if(typeof enabled!=='boolean'||req.body?.confirmed!==true)return res.status(400).json({error:'Confirme a operação.'});
const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i){await c.query('ROLLBACK');return res.status(404).json({error:'Setor não encontrado.'})}
if(enabled&&!i.sales_enabled){
if(blockedSku(i.sku)||!i.price_cents||i.verified<1){await c.query('ROLLBACK');return res.status(409).json({error:'Setor sem preço, sem ingressos conferidos ou bloqueado por regra de negócio.'})}
const {rows:[u]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates p LEFT JOIN vp_pdf_reviews r ON r.candidate_id=p.id WHERE p.sku=$1 AND r.candidate_id IS NULL',[i.sku]);
const {rows:[b]}=await c.query("SELECT count(*)::integer AS n FROM vp_pdf_candidates p JOIN vp_pdf_reviews r ON r.candidate_id=p.id WHERE p.sku=$1 AND r.decision='accepted' AND r.transferable IS NOT TRUE",[i.sku]);
if(u.n||b.n){await c.query('ROLLBACK');return res.status(409).json({error:'Há PDFs sem conferência individual ou sem confirmação de transferência permitida.'})}
await c.query('UPDATE vp_inventory SET sales_enabled=true,sales_enabled_by=$2,sales_enabled_at=now() WHERE sku=$1',[i.sku,uid])}
else if(!enabled&&i.sales_enabled)await c.query('UPDATE vp_inventory SET sales_enabled=false WHERE sku=$1',[i.sku]);
await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,enabled?'sales_enabled':'sales_disabled',JSON.stringify({})]);
await c.query('COMMIT');res.json({ok:true,enabled})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});

app.get('/api/admin/orders',async(req,res)=>{try{await admin(req);await setup();const {rows}=await pool.query(`SELECT o.id,o.buyer_name,o.buyer_email,o.provider_payment_id,o.commerce_mode,o.terms_version,o.late_payment,o.dispute_status,o.dispute_note,o.refunded_at,o.refund_reason,o.ticket_invalidation_required,o.qty,o.unit_cents,o.payment_method,o.payment_status,o.delivery_status,o.created_at,o.paid_at,o.delivered_at,i.event_name,i.sector,COALESCE((SELECT json_agg(json_build_object('ticket_id',t.id,'pdf_hash',t.pdf_hash,'filename',p.filename) ORDER BY t.id) FROM vp_order_tickets a JOIN vp_ticket_register t ON t.id=a.ticket_id LEFT JOIN vp_pdf_candidates p ON p.pdf_hash=t.pdf_hash WHERE a.order_id=o.id),'[]'::json) AS tickets FROM vp_orders o JOIN vp_inventory i ON i.sku=o.sku ORDER BY o.created_at DESC LIMIT 200`);res.json({items:rows,limit:200})}catch(e){report(e,res)}});
app.post('/api/admin/orders/:id/delivered',async(req,res)=>{try{const uid=await admin(req);await setup();if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(req.params.id)||req.body?.confirmed!==true)return res.status(400).json({error:'Confirme o envio dos PDFs.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[o]}=await c.query('SELECT * FROM vp_orders WHERE id=$1 FOR UPDATE',[req.params.id]);if(!o){await c.query('ROLLBACK');return res.status(404).json({error:'Pedido não encontrado.'})}if(o.payment_status!=='approved'||!o.provider_payment_id||!o.paid_at){await c.query('ROLLBACK');return res.status(409).json({error:'Pagamento não confirmado.'})}if(o.dispute_status==='open'||o.ticket_invalidation_required){await c.query('ROLLBACK');return res.status(409).json({error:'Pedido em contestação ou com ingressos a invalidar. Não envie PDFs.'})}const {rows:[n]}=await c.query("SELECT count(*)::integer AS n FROM vp_order_tickets a JOIN vp_ticket_register t ON t.id=a.ticket_id WHERE a.order_id=$1 AND t.sku=$2 AND t.status='sold'",[o.id,o.sku]);if(n.n!==o.qty){await c.query('ROLLBACK');return res.status(409).json({error:'Ingressos não atribuídos corretamente ao pedido.'})}if(o.delivery_status!=='delivered'){await c.query("UPDATE vp_orders SET delivery_status='delivered',delivered_at=now(),delivered_by=$2 WHERE id=$1",[o.id,uid]);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,o.sku,'delivery_confirmed',JSON.stringify({order_id:o.id})])}await c.query('COMMIT');res.json({ok:true})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});
app.get('/api/admin/inventory/:sku/review',async(req,res)=>{try{await admin(req);await setup();const offset=Number(req.query.offset||0);if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return res.status(400).json({error:'Página inválida.'});const {rows}=await pool.query("SELECT p.id,p.filename,p.pdf_hash,p.created_at,r.decision,r.reviewed_at FROM vp_pdf_candidates p LEFT JOIN vp_pdf_reviews r ON r.candidate_id=p.id WHERE p.sku=$1 ORDER BY p.created_at,p.id LIMIT 51 OFFSET $2",[req.params.sku,offset]);res.json({items:rows.slice(0,50),more:rows.length>50})}catch(e){report(e,res)}});
app.post('/api/admin/inventory/:sku/review/:id',async(req,res)=>{try{const uid=await admin(req);await setup();const {decision,issuer,reference,evidence,confirmed,transferable}=req.body||{};if(!/^[0-9a-f-]{36}$/i.test(req.params.id)||!['accepted','rejected'].includes(decision)||typeof evidence!=='string'||evidence.trim().length<15||evidence.length>500||typeof issuer!=='string'||issuer.trim().length<2||issuer.length>100||(decision==='accepted'&&(confirmed!==true||transferable!==true||typeof reference!=='string'||reference.trim().length<3||reference.length>200)))return res.status(400).json({error:'Informe emissor, evidência, referência individual e confirme autenticidade e transferência permitida.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i||i.sales_enabled){await c.query('ROLLBACK');return res.status(409).json({error:'Setor indisponível para revisão.'})}const {rows:[p]}=await c.query('SELECT * FROM vp_pdf_candidates WHERE id=$1 AND sku=$2 FOR UPDATE',[req.params.id,i.sku]);if(!p){await c.query('ROLLBACK');return res.status(404).json({error:'PDF não encontrado.'})}const prev=await c.query('SELECT 1 FROM vp_pdf_reviews WHERE candidate_id=$1',[p.id]);if(prev.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'PDF já revisado.'})}if(decision==='accepted'){if(i.verified>=i.declared){await c.query('ROLLBACK');return res.status(409).json({error:'Limite do estoque declarado.'})}const refHash=crypto.createHash('sha256').update(JSON.stringify([issuer.trim().normalize('NFKC').toLowerCase(),reference.trim().normalize('NFKC')])).digest('hex');const insert=await c.query("INSERT INTO vp_ticket_register(id,sku,issuer_ref_hash,pdf_hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",[crypto.randomUUID(),i.sku,refHash,p.pdf_hash]);if(!insert.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'Referência ou PDF já registrado como ingresso.'})}await c.query('UPDATE vp_inventory SET verified=verified+1 WHERE sku=$1',[i.sku])}await c.query('INSERT INTO vp_pdf_reviews(candidate_id,reviewer_uid,issuer,evidence,decision,transferable) VALUES($1,$2,$3,$4,$5,$6)',[p.id,uid,issuer.trim(),evidence.trim(),decision,decision==='accepted']);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,'manual_review',JSON.stringify({candidate_id:p.id,decision})]);await c.query('COMMIT');res.json({ok:true})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});
const BLOCKED_PREFIXES=()=>String(process.env.VP_BLOCKED_SKU_PREFIXES??'shakira-').split(',').map(x=>x.trim()).filter(Boolean);
const blockedSku=sku=>ARCHIVED_SKUS.includes(sku)|| (sku===sandboxFixture.SKU?!sandboxFixture.allowed():BLOCKED_PREFIXES().some(x=>sku.startsWith(x)));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOLD_MINUTES={pix:35,card:15};
/* Cria reserva + pedido pendente na mesma transação. Preço e disponibilidade vêm
   exclusivamente do banco. Idempotente por (uid, requestId). */
async function createPendingOrder(uid,details){
const {sku,qty,name,email,method,requestId,termsVersion,mode}=details||{};
if(typeof uid!=='string'||!uid||typeof sku!=='string'||!Number.isInteger(qty)||qty<1||qty>6||typeof name!=='string'||name.trim().length<2||name.length>120||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['pix','card'].includes(method)||typeof requestId!=='string'||!UUID.test(requestId)||typeof termsVersion!=='string'||!termsVersion||!['sandbox','live'].includes(mode))throw Error('INVALID_CHECKOUT');
await setup();const c=await pool.connect();try{await c.query('BEGIN');
const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[sku]);
const {rows:[prior]}=await c.query('SELECT o.*,r.expires_at FROM vp_orders o JOIN vp_reservations r ON r.id=o.reservation_id WHERE o.buyer_uid=$1 AND o.request_id=$2',[uid,requestId]);
if(prior){if(prior.sku!==sku||prior.qty!==qty||prior.payment_method!==method)throw Error('REQUEST_ID_REUSED');await c.query('COMMIT');return {id:prior.id,reservation_id:prior.reservation_id,qty:prior.qty,unit_cents:prior.unit_cents,total_cents:prior.unit_cents*prior.qty,payment_status:prior.payment_status,expires_at:prior.expires_at,existing:true}}
if(!i||!i.sales_enabled||!i.price_cents||blockedSku(sku)||(sku===sandboxFixture.SKU&&mode!=='sandbox'))throw Error('SALES_DISABLED');
const {rows:[r]}=await c.query("SELECT COALESCE(sum(qty),0)::integer AS held FROM vp_reservations WHERE sku=$1 AND status='held' AND expires_at>now()",[sku]);
const {rows:[t]}=await c.query("SELECT count(*)::integer AS n FROM vp_ticket_register WHERE sku=$1 AND status='available' AND NOT EXISTS(SELECT 1 FROM vp_order_tickets a WHERE a.ticket_id=vp_ticket_register.id)",[sku]);
if(Math.min(i.verified-i.sold,t.n)-r.held<qty)throw Error('INSUFFICIENT_STOCK');
const reservation=crypto.randomUUID(),order=crypto.randomUUID();
const {rows:[hold]}=await c.query("INSERT INTO vp_reservations(id,sku,uid,qty,unit_cents,status,expires_at) VALUES($1,$2,$3,$4,$5,'held',now()+make_interval(mins=>$6)) RETURNING expires_at",[reservation,sku,uid,qty,i.price_cents,HOLD_MINUTES[method]]);
await c.query("INSERT INTO vp_orders(id,reservation_id,buyer_uid,buyer_name,buyer_email,sku,qty,unit_cents,payment_method,request_id,commerce_mode,terms_version,terms_accepted_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())",[order,reservation,uid,name.trim(),email.trim(),sku,qty,i.price_cents,method,requestId,mode,termsVersion]);
await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,sku,'order_created',JSON.stringify({order_id:order,qty,method})]);
await c.query('COMMIT');return {id:order,reservation_id:reservation,qty,unit_cents:i.price_cents,total_cents:i.price_cents*qty,payment_status:'pending',expires_at:hold.expires_at};
}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}

// Cancel only unpaid reservations without any linked order. An order with
// possible payment exposure must be reconciled with the provider first.
async function cancelUnusedReservation(uid,id){
await setup();const c=await pool.connect();try{await c.query('BEGIN');
const {rows:[base]}=await c.query('SELECT sku FROM vp_reservations WHERE id=$1 AND uid=$2',[id,uid]);if(!base)throw Error('RESERVATION_NOT_FOUND');
await c.query('SELECT sku FROM vp_inventory WHERE sku=$1 FOR UPDATE',[base.sku]);
const {rows:[r]}=await c.query('SELECT * FROM vp_reservations WHERE id=$1 AND uid=$2 FOR UPDATE',[id,uid]);if(!r)throw Error('RESERVATION_NOT_FOUND');
const linked=await c.query('SELECT id FROM vp_orders WHERE reservation_id=$1',[id]);if(linked.rowCount||r.status==='paid')throw Error('RECONCILIATION_REQUIRED');
if(r.status==='held'){await c.query("UPDATE vp_reservations SET status=CASE WHEN expires_at<=now() THEN 'expired' ELSE 'cancelled' END WHERE id=$1",[id]);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,r.sku,'reservation_released',JSON.stringify({reservation_id:id})]);}
await c.query('COMMIT');return {ok:true};
}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
app.post('/api/inventory/reservations/:id/cancel',async(req,res)=>{try{const uid=await identity(req);const id=req.params.id;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return res.sendStatus(400);res.json(await cancelUnusedReservation(uid,id));}catch(e){if(e.message==='RESERVATION_NOT_FOUND')return res.sendStatus(404);if(e.message==='RECONCILIATION_REQUIRED')return res.status(409).json({error:'Pedido exige conciliação financeira antes de liberar a reserva.'});report(e,res)}});
return {setup,createPendingOrder,cancelUnusedReservation,blockedSku};
};

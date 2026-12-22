'use strict';
const crypto=require('crypto');
const sandboxFixture=require('./sandbox-fixture');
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
await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}})().catch(e=>{init=null;throw e});return init}
async function admin(req){const uid=await identity(req);if(!process.env.VP_ADMIN_UID||uid!==process.env.VP_ADMIN_UID)throw Error('ADMIN_REQUIRED');return uid}
const report=(e,res)=>res.status(e.message==='ADMIN_REQUIRED'?403:e.message==='LOGIN_REQUIRED'?401:503).json({error:e.message==='ADMIN_REQUIRED'?'Acesso administrativo não autorizado.':e.message==='LOGIN_REQUIRED'?'Faça login.':'Estoque indisponível. Verifique a configuração do banco de dados.'});
app.get('/api/inventory/status',async(req,res)=>{try{await setup();res.json({connected:true,salesEnabled:false})}catch{res.status(503).json({connected:false,salesEnabled:false,error:'Banco de estoque não conectado.'})}});
app.get('/api/admin/inventory',async(req,res)=>{try{await admin(req);await setup();const {rows}=await pool.query(`SELECT i.*,(SELECT count(*)::integer FROM vp_pdf_candidates p WHERE p.sku=i.sku) AS registered,COALESCE((SELECT sum(qty) FROM vp_reservations r WHERE r.sku=i.sku AND r.status='held' AND r.expires_at>now()),0)::integer AS reserved FROM vp_inventory i ORDER BY event_name,sector`);res.json({items:rows.map(r=>({...r,available:r.sales_enabled?Math.max(0,r.verified-r.sold-r.reserved):0}))})}catch(e){report(e,res)}});
app.post('/api/inventory/reserve',(req,res)=>res.status(410).json({error:'Use o checkout para reservar ingressos.'}));

app.patch('/api/admin/inventory/:sku',async(req,res)=>{try{const uid=await admin(req);await setup();const {declared,price_cents}=req.body||{};if(!Number.isInteger(declared)||declared<0||declared>100000||!(price_cents===null||Number.isInteger(price_cents)&&price_cents>0&&price_cents<=100000000))return res.status(400).json({error:'Quantidade ou preço inválido.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i){await c.query('ROLLBACK');return res.status(404).json({error:'Evento não encontrado.'})}const {rows:[n]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates WHERE sku=$1',[i.sku]);if(i.sales_enabled||declared<Math.max(i.verified,n.n)){await c.query('ROLLBACK');return res.status(409).json({error:'Não é possível reduzir abaixo dos registros existentes ou editar enquanto vendas estiverem abertas.'})}await c.query('UPDATE vp_inventory SET declared=$2,price_cents=$3 WHERE sku=$1',[i.sku,declared,price_cents]);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,'edit',JSON.stringify({before:{declared:i.declared,price_cents:i.price_cents},after:{declared,price_cents}})]);await c.query('COMMIT');res.json({ok:true})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});

app.post('/api/admin/inventory/:sku/pdfs',async(req,res)=>{try{const uid=await admin(req);await setup();const items=req.body?.items;if(!Array.isArray(items)||!items.length||items.length>100||items.some(x=>!x||typeof x.hash!=='string'||!/^[a-f0-9]{64}$/.test(x.hash)||typeof x.name!=='string'||x.name.length<1||x.name.length>150))return res.status(400).json({error:'Lote inválido.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i||i.sales_enabled){await c.query('ROLLBACK');return res.status(409).json({error:'Evento indisponível para cadastro (desative as vendas antes de subir PDFs).'})}const {rows:[n]}=await c.query('SELECT count(*)::integer AS n FROM vp_pdf_candidates WHERE sku=$1',[i.sku]);let added=0,duplicates=0,full=0;for(const x of items){if(n.n+added>=i.declared||i.verified+added>=i.declared){full++;continue}const candId=crypto.randomUUID();const uniqueHash=crypto.createHash('sha256').update(x.hash+':'+candId).digest('hex');const r=await c.query('INSERT INTO vp_pdf_candidates(id,sku,pdf_hash,filename) VALUES($1,$2,$3,$4)',[candId,i.sku,uniqueHash,x.name]);if(r.rowCount){const refHash=crypto.createHash('sha256').update(JSON.stringify(['auto-batch',candId])).digest('hex');await c.query('INSERT INTO vp_ticket_register(id,sku,issuer_ref_hash,pdf_hash) VALUES($1,$2,$3,$4)',[crypto.randomUUID(),i.sku,refHash,uniqueHash]);await c.query("INSERT INTO vp_pdf_reviews(candidate_id,reviewer_uid,issuer,evidence,decision,transferable) VALUES($1,$2,'Lote','Aprovado automaticamente em lote','accepted',true)",[candId]);added++}}if(added>0)await c.query('UPDATE vp_inventory SET verified=verified+$2 WHERE sku=$1',[i.sku,added]);await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)',[uid,i.sku,'pdf_candidates_auto_verified',JSON.stringify({added,duplicates,full})]);await c.query('COMMIT');res.json({added,duplicates,full})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});

app.post('/api/admin/inventory/:sku/sales',async(req,res)=>{try{const uid=await admin(req);await setup();const enabled=req.body?.enabled;if(typeof enabled!=='boolean'||req.body?.confirmed!==true)return res.status(400).json({error:'Confirme a operação.'});
const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[req.params.sku]);if(!i){await c.query('ROLLBACK');return res.status(404).json({error:'Setor não encontrado.'})}
if(enabled&&!i.sales_enabled){

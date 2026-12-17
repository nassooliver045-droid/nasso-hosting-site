'use strict';
const crypto=require('crypto');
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
['shakira-camarote','Shakira — Balneário Camboriú','Camarote Corporativo',null,200]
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
for(const row of initial)await c.query('INSERT INTO vp_inventory(sku,event_name,sector,price_cents,declared) VALUES($1,$2,$3,$4,$5) ON CONFLICT(sku) DO NOTHING',row);
await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}})().catch(e=>{init=null;throw e});return init}
async function admin(req){const uid=await identity(req);if(!process.env.VP_ADMIN_UID||uid!==process.env.VP_ADMIN_UID)throw Error('ADMIN_REQUIRED');return uid}
const report=(e,res)=>res.status(e.message==='ADMIN_REQUIRED'?403:e.message==='LOGIN_REQUIRED'?401:503).json({error:e.message==='ADMIN_REQUIRED'?'Acesso administrativo não autorizado.':e.message==='LOGIN_REQUIRED'?'Faça login.':'Estoque indisponível. Verifique a configuração do banco de dados.'});
app.get('/api/inventory/status',async(req,res)=>{try{await setup();res.json({connected:true,salesEnabled:false})}catch{res.status(503).json({connected:false,salesEnabled:false,error:'Banco de estoque não conectado.'})}});
app.get('/api/admin/inventory',async(req,res)=>{try{await admin(req);await setup();const {rows}=await pool.query(`SELECT i.*,COALESCE((SELECT sum(qty) FROM vp_reservations r WHERE r.sku=i.sku AND r.status='held' AND r.expires_at>now()),0)::integer AS reserved FROM vp_inventory i ORDER BY event_name,sector`);res.json({items:rows.map(r=>({...r,available:r.sales_enabled?Math.max(0,r.verified-r.sold-r.reserved):0}))})}catch(e){report(e,res)}});
app.post('/api/inventory/reserve',async(req,res)=>{try{const uid=await identity(req);await setup();const {sku,qty}=req.body||{};if(typeof sku!=='string'||!Number.isInteger(qty)||qty<1||qty>6)return res.status(400).json({error:'Seleção inválida.'});const c=await pool.connect();try{await c.query('BEGIN');const {rows:[i]}=await c.query('SELECT * FROM vp_inventory WHERE sku=$1 FOR UPDATE',[sku]);if(!i||!i.sales_enabled||!i.price_cents){await c.query('ROLLBACK');return res.status(409).json({error:'Vendas ainda indisponíveis.'})}await c.query("UPDATE vp_reservations SET status='expired' WHERE sku=$1 AND status='held' AND expires_at<=now()",[sku]);const {rows:[r]}=await c.query("SELECT COALESCE(sum(qty),0)::integer AS reserved FROM vp_reservations WHERE sku=$1 AND status='held'",[sku]);if(i.verified-i.sold-r.reserved<qty){await c.query('ROLLBACK');return res.status(409).json({error:'Estoque insuficiente.'})}const id=crypto.randomUUID();const {rows:[hold]}=await c.query("INSERT INTO vp_reservations(id,sku,uid,qty,unit_cents,status,expires_at) VALUES($1,$2,$3,$4,$5,'held',now()+interval '15 minutes') RETURNING id,sku,qty,unit_cents,expires_at",[id,sku,uid,qty,i.price_cents]);await c.query('COMMIT');res.json(hold)}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch(e){report(e,res)}});
};

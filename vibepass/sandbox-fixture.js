'use strict';
const crypto = require('crypto');
const SKU = 'homologacao-teste';
function allowed(env = process.env) {
  if (env.VP_SEED_SANDBOX !== 'enabled' || env.VP_ENV_LABEL !== 'staging' ||
      env.VP_COMMERCE_MODE !== 'sandbox' || env.VP_SANDBOX_ADMIN_ONLY !== 'enabled' ||
      !env.VP_ADMIN_UID || env.MP_ACCESS_TOKEN || !env.VP_SANDBOX_DB_HOST) return false;
  try {
    const u = new URL(env.DATABASE_URL);
    return u.hostname.replace(/-pooler\./, '.') === env.VP_SANDBOX_DB_HOST.replace(/-pooler\./, '.') && (u.protocol === 'postgresql:' || u.protocol === 'postgres:');
  } catch { return false; }
}
async function seed(c, env = process.env) {
  if (!allowed(env)) return false;
  const created = await c.query(
    "INSERT INTO vp_inventory(sku,event_name,sector,price_cents,declared,verified,sales_enabled) VALUES($1,$2,$3,1000,6,6,true) ON CONFLICT(sku) DO NOTHING",
    [SKU, 'Evento fictício de homologação', 'Teste — sem ingresso real']);
  if (!created.rowCount) return false;
  const hash = s => crypto.createHash('sha256').update('vibepass-sandbox-fixture:' + s).digest('hex');
  for (let n = 1; n <= 6; n++) {
    const id = crypto.randomUUID(), pdf = hash('no-real-pdf:' + n);
    await c.query('INSERT INTO vp_pdf_candidates(id,sku,pdf_hash,filename) VALUES($1,$2,$3,$4)', [id,SKU,pdf,'FICTICIO-sem-PDF-'+n]);
    await c.query("INSERT INTO vp_pdf_reviews(candidate_id,reviewer_uid,issuer,evidence,decision,transferable) VALUES($1,$2,$3,$4,'accepted',true)",[id,'sandbox-fixture','SIMULAÇÃO','Registro sintético; não existe PDF nem ingresso real.']);
    await c.query('INSERT INTO vp_ticket_register(id,sku,issuer_ref_hash,pdf_hash) VALUES($1,$2,$3,$4)',[crypto.randomUUID(),SKU,hash('reference:'+n),pdf]);
  }
  await c.query('INSERT INTO vp_inventory_audit(uid,sku,action,details) VALUES($1,$2,$3,$4)', ['sandbox-fixture',SKU,'synthetic_test_stock',JSON.stringify({count:6,real:false})]);
  return true;
}
module.exports = { SKU, allowed, seed };

import pg from 'pg';
import fs from 'node:fs/promises';
const {Pool,types}=pg;
types.setTypeParser(20,Number);types.setTypeParser(1700,Number);
export const pool=new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:15000,idleTimeoutMillis:10000});
export function translate(sql){
 const ignore=/^INSERT OR IGNORE /i.test(sql);
 return (ignore?sql.replace(/^INSERT OR IGNORE /i,'INSERT ')+' ON CONFLICT DO NOTHING':sql)
 .replace(/handle=\? COLLATE NOCASE/g,'lower(handle)=lower(?)')
 .replace(/MAX\((watch_history\.\w+,excluded\.\w+)\)/g,'GREATEST($1)')
 .replace(/SUM\((status='\w+'|v\.moderation_status='\w+'(?: AND COALESCE\(p\.status,'active'\)='active')?)\)/g,'SUM(($1)::int)')
 .replace(/date\(created_at\/1000,'unixepoch'\)/g,"to_char(to_timestamp(created_at/1000.0) AT TIME ZONE 'UTC','YYYY-MM-DD')")
 .replace(/SET count=count\+1/g,'SET count=social_rate_limits.count+1')
 .replace(/\bLIKE\b/g,'ILIKE')
 .replace(/\?/g,(_,i)=>'__PARAM__').replace(/__PARAM__/g,(()=>{let n=0;return()=>'$'+(++n)})());
}
export async function migrate(){
 const c=await pool.connect();
 try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(74162026)');await c.query('CREATE TABLE IF NOT EXISTS vertice_migrations(filename text PRIMARY KEY)');
 for(const f of (await fs.readdir('postgres')).filter(f=>f.endsWith('.sql')).sort()){
 if((await c.query('SELECT 1 FROM vertice_migrations WHERE filename=$1',[f])).rowCount)continue;
 await c.query(await fs.readFile('postgres/'+f,'utf8'));await c.query('INSERT INTO vertice_migrations VALUES($1)',[f]);
 }await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
export const DB={prepare(sql){let args=[];const statement=translate(sql);const query=c=>c.query(statement,args);return {bind(...x){args=x;return this},async run(){const r=await query(pool);return {changes:r.rowCount,meta:{changes:r.rowCount}}},async first(){return (await query(pool)).rows[0]??null},async all(){return {results:(await query(pool)).rows}},query}},async batch(sts){const c=await pool.connect();try{await c.query('BEGIN');const out=[];for(const s of sts){const r=await s.query(c);out.push({changes:r.rowCount,meta:{changes:r.rowCount}})}await c.query('COMMIT');return out}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}};

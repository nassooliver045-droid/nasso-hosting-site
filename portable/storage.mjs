import {S3Client,PutObjectCommand,HeadObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {pool} from './postgres.mjs';
const s3=new S3Client({forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
const key=k=>{if(!/^videos\/[a-f0-9-]+$/.test(k))throw Error('Invalid media key');return {Bucket:process.env.VERTICE_BUCKET,Key:k}};
const missing=e=>['NotFound','NoSuchKey'].includes(e.name)||e.$metadata?.httpStatusCode===404;
const TOTAL=3000000000,PER_USER=200000000;
export const BUCKET={
 async put(k,bytes,o){
  const obj=key(k),owner=o.owner;if(!owner)throw Error('Upload owner missing');
  const c=await pool.connect();try{
   await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(74162027)');
   // Completed uploads are already counted by videos; never release an ambiguous failed upload.
   await c.query("DELETE FROM upload_reservations r WHERE EXISTS(SELECT 1 FROM videos v WHERE 'videos/'||v.id=r.object_key)");
   const r=await c.query('SELECT COALESCE((SELECT SUM(bytes) FROM videos),0)+COALESCE((SELECT SUM(bytes) FROM upload_reservations),0) AS total,COALESCE((SELECT SUM(bytes) FROM videos WHERE owner=$1),0)+COALESCE((SELECT SUM(bytes) FROM upload_reservations WHERE owner=$1),0) AS per_user',[owner]);
   if(Number(r.rows[0].total)+bytes.byteLength>TOTAL||Number(r.rows[0].per_user)+bytes.byteLength>PER_USER)throw Object.assign(Error('Limite beta de armazenamento'),{code:'BETA_STORAGE_LIMIT'});
   await c.query('INSERT INTO upload_reservations(object_key,owner,bytes,created_at) VALUES($1,$2,$3,$4)',[k,owner,bytes.byteLength,Date.now()]);
   await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  try{await s3.send(new PutObjectCommand({...obj,Body:Buffer.from(bytes),ContentType:o.httpMetadata.contentType}))}catch(e){try{await this.delete(k)}catch{}throw e}
 },
 async head(k){try{const r=await s3.send(new HeadObjectCommand(key(k)));return {size:r.ContentLength,writeHttpMetadata(h){h.set('content-type',r.ContentType||'application/octet-stream')}}}catch(e){if(missing(e))return null;throw e}},
 async get(k,{range,expectedSize}){try{const r=await s3.send(new GetObjectCommand({...key(k),Range:'bytes='+range.offset+'-'+(range.offset+range.length-1)}));if(expectedSize!==undefined&&((r.ContentLength!==undefined&&r.ContentLength!==range.length)||(r.ContentRange!==undefined&&r.ContentRange!=='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+expectedSize))){r.Body?.destroy?.();throw Error('Storage range mismatch');}return {body:r.Body.transformToWebStream()}}catch(e){if(missing(e))return null;throw e}},
 async delete(k){await s3.send(new DeleteObjectCommand(key(k)));await pool.query('DELETE FROM upload_reservations WHERE object_key=$1',[k])}
};

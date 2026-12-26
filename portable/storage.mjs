import {S3Client,PutObjectCommand,HeadObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {pool} from './postgres.mjs';
const s3=new S3Client({forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
const key=k=>{if(!/^videos\/[a-f0-9-]+$/.test(k))throw Error('Invalid media key');return {Bucket:process.env.VERTICE_BUCKET,Key:k}};
const missing=e=>['NotFound','NoSuchKey'].includes(e.name)||e.$metadata?.httpStatusCode===404;
export const BUCKET={
 async put(k,bytes,o){const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(74162027)');const r=await c.query('SELECT COALESCE(SUM(bytes),0) AS total FROM videos');if(Number(r.rows[0].total)+bytes.byteLength>4000000000)throw Error('Limite beta de armazenamento');await s3.send(new PutObjectCommand({...key(k),Body:Buffer.from(bytes),ContentType:o.httpMetadata.contentType}));await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}},
 async head(k){try{const r=await s3.send(new HeadObjectCommand(key(k)));return {size:r.ContentLength,writeHttpMetadata(h){h.set('content-type',r.ContentType||'application/octet-stream')}}}catch(e){if(missing(e))return null;throw e}},
 async get(k,{range}){try{const r=await s3.send(new GetObjectCommand({...key(k),Range:'bytes='+range.offset+'-'+(range.offset+range.length-1)}));return {body:r.Body.transformToWebStream()}}catch(e){if(missing(e))return null;throw e}},
 async delete(k){await s3.send(new DeleteObjectCommand(key(k)))}
};

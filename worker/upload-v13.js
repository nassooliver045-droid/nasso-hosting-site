function v13UploadId(value){return typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);}
async function v13FindReceipt(env,owner,requestId){
 return env.DB.prepare('SELECT r.video_id,v.scheduled_at,v.moderation_status FROM upload_receipts r LEFT JOIN videos v ON v.id=r.video_id AND v.owner=r.owner WHERE r.owner=? AND r.request_id=?').bind(owner,requestId).first();
}
function v13ReceiptResponse(receipt){
 if(!receipt)return null;
 if(!receipt.video_id||!receipt.moderation_status)return j({error:'Este envio já foi concluído e o vídeo foi removido.',state:'removed'},410);
 return j({id:receipt.video_id,scheduled_at:receipt.moderation_status==='scheduled'?receipt.scheduled_at??null:null,state:'complete',recovered:true},200);
}
async function v13UploadStatus(env,user,id){
 if(!user)return j({error:'Entre na sua conta.'},401);
 if(!v13UploadId(id))return j({error:'Identificador inválido.'},400);
 const receipt=await v13FindReceipt(env,user.id,id);
 if(!receipt)return j({state:'not_confirmed'},200);
 if(!receipt.video_id||!receipt.moderation_status)return j({state:'removed'},200);
 return j({state:'complete',id:receipt.video_id,scheduled_at:receipt.moderation_status==='scheduled'?receipt.scheduled_at??null:null},200);
}
async function v13CommitUpload(env,{owner,requestId,id,statement,scheduled}){
 if(!requestId){try{await statement.run();}catch(e){await env.BUCKET.delete('videos/'+id);throw e;}return j({id,scheduled_at:scheduled},201);}
 try{
  await env.DB.batch([statement,env.DB.prepare('INSERT INTO upload_receipts(owner,request_id,video_id,created_at) VALUES(?,?,?,?)').bind(owner,requestId,id,Date.now())]);
 }catch(e){
  // If the transaction result is ambiguous, never delete a possibly published video.
  let receipt;try{receipt=await v13FindReceipt(env,owner,requestId);}catch{throw e;}
  if(receipt){if(receipt.video_id!==id)try{await env.BUCKET.delete('videos/'+id)}catch{}return v13ReceiptResponse(receipt);}
  // A definitive constraint error cannot have committed this transaction.
  if(e?.code==='23505'||e?.code==='23503'||e?.code==='23514')try{await env.BUCKET.delete('videos/'+id)}catch{}
  throw e;
 }
 return j({id,scheduled_at:scheduled,state:'complete'},201);
}

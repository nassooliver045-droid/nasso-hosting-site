import webpush from 'web-push';
export async function createPush(pool,contact){
 // Generate once in the deployment database; the private key never enters source or client.
 const keys=webpush.generateVAPIDKeys();
 await pool.query('INSERT INTO push_server_keys(id,public_key,private_key) VALUES(1,$1,$2) ON CONFLICT(id) DO NOTHING',[keys.publicKey,keys.privateKey]);
 const {rows:[stored]}=await pool.query('SELECT public_key,private_key FROM push_server_keys WHERE id=1');
 webpush.setVapidDetails('mailto:'+contact,stored.public_key,stored.private_key);
 const lastSent=new Map();
 return {publicKey:stored.public_key,async send(userId){
  const now=Date.now();if(now-(lastSent.get(userId)||0)<10000)return;lastSent.set(userId,now);for(const [id,t] of lastSent)if(now-t>3600000)lastSent.delete(id);
  const {rows}=await pool.query("SELECT e.endpoint,e.p256dh,e.auth FROM push_installations e JOIN profiles p ON p.user_id=e.user_id WHERE e.user_id=$1 AND p.status='active' LIMIT 5",[userId]);
  await Promise.allSettled(rows.map(async s=>{
   try{await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},null,{TTL:3600,urgency:'normal',timeout:5000});}
   catch(e){if([404,410].includes(e.statusCode))await pool.query('DELETE FROM push_installations WHERE endpoint=$1 AND user_id=$2',[s.endpoint,userId]);}
  }));
 }};
}

// Accept only known browser push gateways, never arbitrary destinations.
function validPushSubscription(s){
 if(typeof s?.endpoint!=='string'||s.endpoint.length>2048||typeof s.keys?.p256dh!=='string'||typeof s.keys?.auth!=='string')return false;
 if(!/^[A-Za-z0-9_-]{87}$/.test(s.keys.p256dh)||! /^[A-Za-z0-9_-]{22}$/.test(s.keys.auth))return false;
 try{const u=new URL(s.endpoint),h=u.hostname;return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname!=='/'&&(h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com'));}catch{return false}
}
async function pushApi(req,env,user){
 if(!user)return j({error:'Entre na sua conta.'},401);
 if(req.method==='GET')return j({available:!!env.PUSH,public_key:env.PUSH?.publicKey||null});
 if((await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo.'},403);
 if(!await rateAllow(env,user.id,'push',10,60))return rateDenied();
 const data=await req.json();
 if(req.method==='DELETE'){if(typeof data.endpoint!=='string'||data.endpoint.length>2048)return j({error:'Inscrição inválida.'},400);await env.DB.prepare('DELETE FROM push_installations WHERE endpoint=? AND user_id=?').bind(data.endpoint,user.id).run();return j({ok:true});}
 if(req.method!=='PUT'||!env.PUSH)return j({error:'Notificações do navegador indisponíveis.'},503);
 if(!validPushSubscription(data))return j({error:'Inscrição de navegador inválida ou não compatível.'},400);
 const old=await env.DB.prepare('SELECT user_id FROM push_installations WHERE endpoint=?').bind(data.endpoint).first();
 if(old?.user_id!==user.id){const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM push_installations WHERE user_id=?').bind(user.id).first();if(count.n>=5)return j({error:'Limite de 5 dispositivos por conta.'},409);}
 await env.DB.prepare('INSERT INTO push_installations(endpoint,user_id,p256dh,auth,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,updated_at=excluded.updated_at').bind(data.endpoint,user.id,data.keys.p256dh,data.keys.auth,Date.now()).run();
 return j({ok:true});
}

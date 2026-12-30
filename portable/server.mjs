// Render beta adapter. Authenticated content stays private; only install assets and legal drafts are public.
import http from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {DB,migrate,pool} from './postgres.mjs';
import {BUCKET} from './storage.mjs';
import {createNeonBridge} from './neon-auth.mjs';
import {PUBLIC_ASSETS,LEGAL,trustedMutation,requestLimit} from './request-policy.mjs';
import worker from '../dist/server/index.js';
import {createInviteStore} from './invite-store.mjs';
import {invitePages} from './invite-pages.mjs';
import {createGrowthStore} from './growth-store.mjs';
import {growthPages} from './growth-pages.mjs';
import {landingSource} from './growth-policy.mjs';
import {createPush} from './push.mjs';
import {createBetaMonitor} from './beta-monitor.mjs';
import {capacityGate,coalescePending,readLimitedBody} from './capacity.mjs';
import {checkProbe,createMediaValidator} from './media-v14.mjs';
import {createViewRecorder} from './view-v16.mjs';
import {createPresence,presenceEntry} from './presence-v19.mjs';
import {safeSharedDestination,sharedLanding} from './deep-links-v20.mjs';
import {createDailyPresence} from './growth-v21.mjs';
import {checkSampleEncoder,createPublicSamples} from './public-samples-v31.mjs';
import {createReferrals} from './referrals-v32.mjs';
import {conversionFunnel} from './funnel-v34.mjs';
const origin=new URL(process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL).origin;
const allowEmails=(process.env.VERTICE_BETA_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
if(!origin.startsWith('https://')||!allowEmails.length||!process.env.DATABASE_URL||!process.env.NEON_AUTH_BASE_URL||!process.env.VERTICE_BUCKET||!process.env.VERTICE_ADMIN_EMAIL||!allowEmails.includes(process.env.VERTICE_ADMIN_EMAIL.toLowerCase()))throw Error('Configure ambiente beta.');
await checkProbe(); // Fail deployment health check rather than publishing unvalidated media.
try{await checkSampleEncoder();console.log("V31 encoder de amostras disponível")}catch(e){console.warn("V31 encoder de amostras indisponível",e.name)}
await migrate();
const presence=createPresence(pool),dailyPresence=createDailyPresence(pool),samples=createPublicSamples(pool,BUCKET),referrals=createReferrals(pool);
async function recordPresence(id){await presence.record(id);try{await referrals.confirm(id)}catch(e){console.error("Referral confirmation failed",e.name)}try{await dailyPresence.record(id)}catch(e){console.error("Daily presence failed",e.name)}}
const invites=createInviteStore(pool,allowEmails);
const growth=createGrowthStore(pool);
const growthPage=growthPages(growth,process.env.VERTICE_ADMIN_EMAIL.toLowerCase());
const launch=invitePages(invites,process.env.VERTICE_ADMIN_EMAIL.toLowerCase());
const auth=createNeonBridge({origin,allowEmails,baseUrl:process.env.NEON_AUTH_BASE_URL,additionalAllowed:email=>invites.isAllowed(email),publicRegistration:()=>invites.publicOpen(),recordRegistration:email=>invites.recordRegistration(email),recordReferral:(id,next)=>referrals.register(id,next),confirmReferral:id=>referrals.confirm(id),async rateLimit(email,action){
 const window=Math.floor(Date.now()/60000)*60000;
 const r=await pool.query("INSERT INTO auth_rate_limits(email,action,window_start,count) VALUES($1,$2,$3,1) ON CONFLICT(email,action,window_start) DO UPDATE SET count=auth_rate_limits.count+1 RETURNING count",[email,action,window]);
 if(r.rows[0].count===1)await pool.query("DELETE FROM auth_rate_limits WHERE window_start<$1",[Date.now()-86400000]);
 if(r.rows[0].count>8)return false;
 if(['register','resend','forgot'].includes(action)){
 const global=await pool.query("INSERT INTO auth_rate_limits(email,action,window_start,count) VALUES('__global_email__','dispatch',$1,1) ON CONFLICT(email,action,window_start) DO UPDATE SET count=auth_rate_limits.count+1 RETURNING count",[window]);
 if(global.rows[0].count>30)return false;
 }
 return true;
}});
let PUSH=null;try{PUSH=await createPush(pool,process.env.VERTICE_ADMIN_EMAIL)}catch(e){console.error('Push setup unavailable',e.name)}
const monitor=createBetaMonitor({invited:new Set(allowEmails).size});
const mediaGate=capacityGate(12,4),feedGate=capacityGate(6,2),uploadGate=capacityGate(2,1),pendingSessions=coalescePending(64);
const validator=createMediaValidator(),adminGate=capacityGate(1,1),sampleReadGate=capacityGate(4,4);
const env={DB,BUCKET,PUSH,V16_RECORD_VIEW:createViewRecorder(pool),V14_MEDIA_VALIDATE:validator.validate,MEDIA_DB_METADATA:true,MP_SANDBOX:{enabled:process.env.VERTICE_MP_TEST_ENABLED,token:process.env.VERTICE_MP_TEST_TOKEN,seller_id:process.env.VERTICE_MP_TEST_SELLER_ID,buyer_email:process.env.VERTICE_MP_TEST_BUYER_EMAIL},VERTICE_ADMIN_EMAIL:process.env.VERTICE_ADMIN_EMAIL,async BETA_STATUS(){
 const r=await pool.query("SELECT COALESCE((SELECT SUM(bytes) FROM videos),0)+COALESCE((SELECT SUM(r.bytes) FROM upload_reservations r WHERE NOT EXISTS(SELECT 1 FROM videos v WHERE 'videos/'||v.id=r.object_key)),0) AS bytes");
 const integrity=await pool.query("SELECT COUNT(*) AS pending,COALESCE(SUM(bytes),0) AS bytes,COUNT(*) FILTER (WHERE created_at<$1) AS stale FROM upload_reservations r WHERE NOT EXISTS(SELECT 1 FROM videos v WHERE 'videos/'||v.id=r.object_key)",[Date.now()-3600000]);
 const memory=process.memoryUsage();return {version:'V51',presence:await presence.snapshot(),validation:validator.snapshot(),integrity:integrity.rows[0],...monitor.snapshot(),performance:monitor.performance(),memory:{rssMiB:Math.round(memory.rss/1048576),heapMiB:Math.round(memory.heapUsed/1048576)},capacity:{media:mediaGate.snapshot(),feed:feedGate.snapshot(),uploads:uploadGate.snapshot()},invited:await invites.count(),publicRegistration:await invites.publicOpen(),groupLimit:null,storageBytes:Number(r.rows[0].bytes),storageLimit:3000000000};
}};
const error=(status,message,extra={})=>Response.json({error:message},{status,headers:{'cache-control':'no-store',...extra}});
async function send(res,reply){
 const outgoing=Object.fromEntries(reply.headers);const cookies=reply.headers.getSetCookie();if(cookies.length)outgoing['set-cookie']=cookies;
 res.writeHead(reply.status,{'referrer-policy':'same-origin','x-content-type-options':'nosniff',...outgoing});
 if(reply.body){try{await pipeline(Readable.fromWeb(reply.body),res)}catch(e){if(e.code!=='ERR_STREAM_PREMATURE_CLOSE'&&e.code!=='ECONNRESET')console.error('Response stream failed',e.name)}}else res.end();
}
let nextScheduledCheck=0,scheduledCheck=null;
async function publishDue(){if(scheduledCheck)return scheduledCheck;if(Date.now()<nextScheduledCheck)return;nextScheduledCheck=Date.now()+15000;scheduledCheck=pool.query("UPDATE videos v SET moderation_status='published',created_at=v.scheduled_at WHERE v.moderation_status='scheduled' AND v.scheduled_at<=$1 AND EXISTS(SELECT 1 FROM profiles p WHERE p.user_id=v.owner AND p.status='active')",[Date.now()]).catch(e=>{nextScheduledCheck=0;console.error('Scheduled publication failed',e.name);}).finally(()=>{scheduledCheck=null});return scheduledCheck;}
const server=http.createServer(async(req,res)=>{const releases=[];try{
 const url=new URL(req.url,origin);const started=Date.now();res.once('finish',()=>monitor.record({path:url.pathname,method:req.method,status:res.statusCode,elapsed:Date.now()-started}));res.once('close',()=>{if(!res.writableFinished)monitor.interrupted({path:url.pathname});});if(url.origin!==origin)return await send(res,error(400,'Endereço inválido.'));
 if(url.pathname==='/healthz')return await send(res,new Response('ok',{headers:{'x-vertice-release':'V51','cache-control':'no-store'}}));
 const headers=new Headers(req.headers);for(const key of [...headers.keys()])if(key.startsWith('oai-authenticated-')||key==='oai-sites-authorization')headers.delete(key);
 const path=url.pathname,method=req.method,mutation=!['GET','HEAD','OPTIONS'].includes(method),authRoute=path.startsWith('/auth/'),asset=PUBLIC_ASSETS.has(path),legal=LEGAL.has(path),publicLaunch=path==='/conheca'||path==='/convite',adminInvite=path==='/admin/invites',growthRoute=path==='/feedback'||path==='/admin/acquisition';
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE'].includes(method))return await send(res,error(405,'Método indisponível.'));
 if(mutation&&!trustedMutation(headers,origin))return await send(res,error(403,'Origem não autorizada. Atualize a página.'));
 if(path==='/compartilhado'&&method==='GET'){const next=safeSharedDestination(url.searchParams.get('next'));const id=next?new URL(next,origin).searchParams.get('v'):null;return await send(res,sharedLanding(next,await invites.publicOpen(),id?await samples.info(id):null));}
 const publicSample=path.match(/^\/amostra\/([a-f0-9-]{36})\/media$/);
 if(publicSample&&['GET','HEAD'].includes(method)){const release=sampleReadGate.enter('public');if(!release)return await send(res,error(429,'Amostras ocupadas. Tente novamente.'));releases.push(release);return await send(res,await samples.media(new Request(url,{method,headers}),publicSample[1]));}
 if(path==='/signin-with-chatgpt'||path==='/signout-with-chatgpt')return await send(res,new Response(null,{status:303,headers:{location:path.includes('signout')?'/auth/logout':'/auth/login'}}));
 // Check the verified session before accepting uploads or other request bodies.
 let account=null;
 if(!authRoute&&!asset&&!legal&&!publicLaunch){
  account=await pendingSessions(headers.get('cookie'),()=>auth.account(new Request(url,{method:'GET',headers})));
  if(!account)return await send(res,path.startsWith('/api/')?error(401,'Entre na sua conta.'):new Response(null,{status:303,headers:{location:path==='/'?(safeSharedDestination('/'+url.search)?'/compartilhado?next='+encodeURIComponent(safeSharedDestination('/'+url.search)):'/conheca'):'/auth/login'}}));
  const administrative=path==='/admin'||path.startsWith('/admin/')||path.startsWith('/api/admin/');
  if(administrative&&account.email!==process.env.VERTICE_ADMIN_EMAIL.toLowerCase())return await send(res,error(403,'Acesso restrito ao administrador.'));
  if(administrative&&mutation){
   if(headers.get('origin')!==origin)return await send(res,error(403,'Atualize a página administrativa e tente novamente.'));
   const release=adminGate.enter(account.id);if(!release)return await send(res,error(429,'Outra operação administrativa está em andamento.',{'retry-after':'3'}));releases.push(release);
  }
  headers.set('oai-authenticated-user-id',account.id);headers.set('oai-authenticated-user-email',account.email);headers.set('oai-authenticated-user-full-name','Criador');
 }
 if(account&&method==='GET'){
  if(path.startsWith('/api/'))await publishDue();
  const gate=/^\/api\/(?:videos\/[a-f0-9-]+\/media|admin\/media\/[a-f0-9-]+)$/.test(path)?mediaGate:path==='/api/videos'||path==='/api/search'?feedGate:null;
  if(gate){const release=gate.enter(account.id);if(!release)return await send(res,error(429,'Muitas solicitações simultâneas. Aguarde alguns segundos.',{'retry-after':'5'}));releases.push(release);}
 }
 if(mutation&&!authRoute)headers.set('origin',origin);
 if((asset||legal)&&mutation)return await send(res,error(405,'Método indisponível.'));
 const init={method,headers};
 if(mutation){
  const limit=requestLimit(path),length=headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))return await send(res,error(413,'Arquivo ou solicitação grande demais.'));
  if(path==='/api/upload'){
   if(!account||method!=='PUT')return await send(res,error(405,'Método indisponível.'));
   const release=uploadGate.enter(account.id);if(!release){res.setHeader('connection','close');return await send(res,error(429,'Há outros envios em andamento. Tente novamente em instantes.',{'retry-after':'15'}));}releases.push(release);
  }
  try{init.body=await readLimitedBody(req.iterator({destroyOnReturn:false}),limit,length===null?null:Number(length));}catch(e){if(e.status){res.setHeader('connection','close');return await send(res,error(e.status,e.message));}throw e;}
 }
 // Heartbeat accepts no client identity or timestamp. The verified account is authoritative.
 if(path==='/api/presence'&&method==='POST'&&account){try{await recordPresence(account.id);return await send(res,Response.json({ok:true},{headers:{'cache-control':'no-store'}}));}catch(e){console.error('Presence update failed',e.name);return await send(res,error(503,'Atividade temporariamente indisponível.'));}}
 if(path==='/api/v31/samples'&&account)return await send(res,await samples.own(account,new Request(url,init),null));
 const sampleId=path.match(/^\/api\/v31\/samples\/([a-f0-9-]{36})$/);
 if(sampleId&&account)return await send(res,await samples.own(account,new Request(url,init),sampleId[1]));
 if(path==='/api/v32/referrals'&&account)return await send(res,await referrals.creator(new Request(url,init),account));
 if(path==='/api/admin/funnel-v34'&&method==='GET'&&account){const days=Number(url.searchParams.get('days')||28);if(![7,28].includes(days))return await send(res,error(400,'Período inválido.'));return await send(res,Response.json(await conversionFunnel(pool,days),{headers:{'cache-control':'no-store'}}));}
 if(path==='/api/admin/growth-v21'&&method==='GET'&&account){const days=Number(url.searchParams.get('days')||7);if(![7,28].includes(days))return await send(res,error(400,'Período inválido.'));return await send(res,Response.json(await dailyPresence.snapshot(days),{headers:{'cache-control':'no-store'}}));}
 if(path==='/api/admin/presence'&&method==='GET'&&account)return await send(res,Response.json(await presence.snapshot(),{headers:{'cache-control':'no-store'}}));
 if(method==='HEAD'&&asset)init.method='GET';
 const request=new Request(url,init),reply=authRoute?await auth.handle(request):(publicLaunch||adminInvite)?await launch(request,account):growthRoute?await growthPage(request,account):await worker.fetch(request,env);
 if(account&&presenceEntry(path,method,reply.status)){try{await recordPresence(account.id)}catch(e){console.error('Presence entry failed',e.name);}}
 if(method==='GET'&&reply.status===200){try{if(path==='/conheca')await growth.landing(landingSource(url,headers.get('referer')));else if(path==='/api/videos'&&account)await growth.activity(account.id);}catch(e){console.error('Beta analytics failed',e.name);}}
 if(method==='HEAD'){await reply.body?.cancel();return await send(res,new Response(null,{status:reply.status,headers:reply.headers}));}
 await send(res,reply);
 }catch(e){console.error('Request failed',e.name);if(!res.headersSent)await send(res,error(500,'Erro interno.'));else res.destroy()}finally{for(const release of releases)release()}});
server.requestTimeout=120000;server.headersTimeout=15000;
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('YourClips beta pronta · V51'));

// Render beta adapter: one Node process and one persistent volume. No hosted Sites headers are trusted.
import http from 'node:http';
import {Readable} from 'node:stream';
import {DB,migrate,pool} from './postgres.mjs';
import {BUCKET} from './storage.mjs';
import {createNeonBridge} from './neon-auth.mjs';
import worker from '../dist/server/index.js';
const origin=new URL(process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL).origin;
const allowEmails=(process.env.VERTICE_BETA_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
if(!origin?.startsWith('https://')||!allowEmails.length||!process.env.DATABASE_URL||!process.env.NEON_AUTH_BASE_URL||!process.env.VERTICE_BUCKET||!process.env.VERTICE_ADMIN_EMAIL||!allowEmails.includes(process.env.VERTICE_ADMIN_EMAIL.toLowerCase()))throw Error('Configure ambiente beta.');
await migrate();
const auth=createNeonBridge({origin,allowEmails,baseUrl:process.env.NEON_AUTH_BASE_URL});
const env={DB,BUCKET,VERTICE_ADMIN_EMAIL:process.env.VERTICE_ADMIN_EMAIL};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);if(url.origin!==origin){res.writeHead(400);res.end();return}
 if(url.pathname==='/healthz'){res.writeHead(200,{'content-type':'text/plain'});res.end('ok');return}
 const headers=new Headers(req.headers);for(const key of [...headers.keys()])if(key.startsWith('oai-authenticated-')||key==='oai-sites-authorization')headers.delete(key);
 const init={method:req.method,headers};if(!['GET','HEAD'].includes(req.method)){const authRoute=url.pathname.startsWith('/auth/');const limit=authRoute?16384:42*1024*1024;let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>limit){res.writeHead(413);res.end('Arquivo muito grande');return}chunks.push(c)}init.body=Buffer.concat(chunks)}
 let request=new Request(url,init),reply;
 if(url.pathname.startsWith('/auth/'))reply=await auth.handle(request,req.socket.remoteAddress);
 else if(url.pathname==='/signin-with-chatgpt')reply=new Response(null,{status:303,headers:{location:'/auth/login'}});
 else if(url.pathname==='/signout-with-chatgpt')reply=new Response(null,{status:303,headers:{location:'/auth/logout'}});
 else{const account=await auth.account(request);const legal=['/termos','/privacidade','/comunidade'].includes(url.pathname);if(!account&&!legal){reply=url.pathname.startsWith('/api/')?Response.json({error:'Entre na sua conta.'},{status:401}):new Response(null,{status:303,headers:{location:'/auth/login'}})}else{if(account){headers.set('oai-authenticated-user-id',account.id);headers.set('oai-authenticated-user-email',account.email);headers.set('oai-authenticated-user-full-name',account.email.split('@')[0]);}request=new Request(url,{...init,headers});reply=await worker.fetch(request,env);}}
 const outgoing=Object.fromEntries(reply.headers);const cookies=reply.headers.getSetCookie();if(cookies.length)outgoing['set-cookie']=cookies;res.writeHead(reply.status,outgoing);if(reply.body)Readable.fromWeb(reply.body).pipe(res);else res.end();
 }catch(e){console.error('Request failed',e.name);if(!res.headersSent)res.writeHead(500);res.end('Erro interno.')}});
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Vértice beta pronta'));

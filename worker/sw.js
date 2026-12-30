// Network-first navigation only. No private pages, messages, videos or API data are cached.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.mode!=='navigate'||req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 event.respondWith(fetch(req).catch(()=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YourClips offline</title><link rel="icon" type="image/png" href="/yourclips-icon-v51-192.png"><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#101114;color:#f7f7f4;font:17px system-ui}main{padding:24px;max-width:340px}strong{color:#c9fa51;font-size:32px}a{color:#c9fa51}</style><main><strong>YourClips</strong><h1>Sem conexão</h1><p>Conecte-se à internet para abrir seus vídeos e mensagens.</p><a href="/">Tentar novamente</a></main></html>',{status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'"}})));
});

// Generic, privacy-preserving lock-screen notifications. No message or actor information.
self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('YourClips',{body:'Você tem uma nova atividade. Abra o YourClips para conferir.',icon:'/yourclips-icon-v51-192.png',tag:'vertice-activity'})));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const url=new URL('/?notifications=1',self.location.origin).href;const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});const client=windows.find(w=>new URL(w.url).origin===self.location.origin);if(client){await client.navigate(url);await client.focus();}else await self.clients.openWindow(url);})());});

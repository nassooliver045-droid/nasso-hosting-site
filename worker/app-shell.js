function pwaAsset(path){
 const headers={'x-content-type-options':'nosniff','cache-control':'public, max-age=3600'};
 if(path==='/illustrations.jpg'&&COVER_ASSET)return new Response(Uint8Array.from(atob(COVER_ASSET),c=>c.charCodeAt(0)),{headers:{...headers,'content-type':'image/jpeg'}});
 if(path==='/manifest.webmanifest'||path==='/yourclips.webmanifest')return new Response(JSON.stringify({id:'/',name:'YourClips',short_name:'YourClips',description:'Descubra, crie e compartilhe vídeos curtos.',lang:'pt-BR',start_url:'/',scope:'/',display:'standalone',background_color:'#101114',theme_color:'#101114',icons:[{src:'/yourclips-icon-v51-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/yourclips-icon-v51-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]}),{headers:{...headers,'cache-control':'no-cache, must-revalidate','content-type':'application/manifest+json'}});
 if(['/icon-192.png','/icon-512.png','/yourclips-icon-v51-192.png','/yourclips-icon-v51-512.png','/yourclips-icon-192.png','/yourclips-icon-512.png','/favicon.ico'].includes(path))return new Response(Uint8Array.from(atob((path.includes('192')||path==='/favicon.ico')?PWA_ICON_192:PWA_ICON_512),c=>c.charCodeAt(0)),{headers:{...headers,'cache-control':'no-cache, must-revalidate','content-type':'image/png'}});
 if(path==='/sw.js')return new Response(PWA_SW,{headers:{...headers,'cache-control':'no-cache','content-type':'application/javascript; charset=utf-8','service-worker-allowed':'/'}});
 return null;
}

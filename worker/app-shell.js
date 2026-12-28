function pwaAsset(path){
 const headers={'x-content-type-options':'nosniff','cache-control':'public, max-age=3600'};
 if(path==='/illustrations.jpg'&&COVER_ASSET)return new Response(Uint8Array.from(atob(COVER_ASSET),c=>c.charCodeAt(0)),{headers:{...headers,'cache-control':'private, max-age=3600','content-type':'image/jpeg'}});
 if(path==='/manifest.webmanifest')return new Response(JSON.stringify({id:'/',name:'Vértice — vídeos curtos',short_name:'Vértice',description:'Descubra, crie e compartilhe vídeos curtos.',lang:'pt-BR',start_url:'/',scope:'/',display:'standalone',background_color:'#101114',theme_color:'#101114',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]}),{headers:{...headers,'content-type':'application/manifest+json'}});
 if(path==='/icon-192.png'||path==='/icon-512.png')return new Response(Uint8Array.from(atob(path.includes('192')?PWA_ICON_192:PWA_ICON_512),c=>c.charCodeAt(0)),{headers:{...headers,'content-type':'image/png'}});
 if(path==='/sw.js')return new Response(PWA_SW,{headers:{...headers,'cache-control':'no-cache','content-type':'application/javascript; charset=utf-8','service-worker-allowed':'/'}});
 return null;
}

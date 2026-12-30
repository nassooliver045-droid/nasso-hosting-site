// Only canonical same-origin content destinations. No arbitrary path, host or redirect.
export function safeSharedDestination(value){
 if(typeof value!=='string'||!value.startsWith('/?')||value.length>700||/[\\\r\n]/.test(value))return '';
 const u=new URL(value,'https://vertice.invalid');if(u.origin!=='https://vertice.invalid'||u.pathname!=='/'||u.hash)return '';
 const entries=[...u.searchParams.entries()];if(entries.length!==1)return '';
 const [key,raw]=entries[0];let val=raw;
 if(key==='v'||key==='ref'){val=val.toLowerCase();if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(val))return '';}
 else if(key==='creator'){val=val.toLowerCase();if(!/^[a-z0-9_.]{3,24}$/.test(val))return '';}
 else if(key==='tag'){val=val.normalize('NFC').toLowerCase();if([...val].length>40||!/^[\p{L}\p{N}\p{M}_]+$/u.test(val)||!/[\p{L}\p{N}]/u.test(val))return '';}
 else return '';
 return '/?'+new URLSearchParams([[key,val]]).toString();
}
export function sharedAuthPath(kind,next=''){
 const safe=safeSharedDestination(next);return '/auth/'+kind+(safe?'?next='+encodeURIComponent(safe):'');
}
const htmlEsc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sharedLanding(next,open,sample=null){
 const safe=safeSharedDestination(next);if(!safe)return new Response(null,{status:303,headers:{location:'/conheca','cache-control':'no-store'}});
 const type=new URL(safe,'https://vertice.invalid').searchParams.keys().next().value;
 const noun=type==='v'?'um vídeo':type==='creator'?'um perfil':'uma hashtag';
 const invited=type==='ref',showSample=type==='v'&&sample?.id===new URL(safe,'https://vertice.invalid').searchParams.get('v');
 const sampleHtml=showSample?'<section><h2>'+htmlEsc(sample.title)+'</h2><p>@'+htmlEsc(sample.handle)+' · Amostra pública de até 8 segundos, sem áudio.</p><video src="/amostra/'+encodeURIComponent(sample.id)+'/media" controls playsinline preload="none" style="width:100%;max-height:52vh;background:#080b0c;border-radius:12px" aria-label="Amostra pública"></video><p><small>Para denunciar ou pedir remoção, escreva a nassooliver045@gmail.com.</small></p></section>':'';
 return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><link rel="icon" type="image/png" href="/yourclips-icon-v51-192.png"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Compartilhado no YourClips</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#263b2b,#101416 62%);font:16px/1.6 system-ui;color:#f3f7f0}main{width:min(430px,calc(100% - 40px));box-sizing:border-box;padding:30px;border:1px solid #39494a;background:#1a2224;border-radius:22px}strong{font-size:24px;color:#c9fa51}h1{line-height:1.15;font-size:32px}p{color:#c2cece}a{display:block;text-align:center;margin:12px 0;color:#101416;background:#c9fa51;border-radius:9px;padding:12px;font-weight:700;text-decoration:none}a.secondary{background:transparent;border:1px solid #526160;color:#e6f2e7}a.back{background:transparent;color:#c9fa51;font-weight:400}a:focus-visible{outline:2px solid #fff;outline-offset:4px}</style><main><strong style="display:flex;gap:8px;align-items:center"><img width="36" height="36" src="/yourclips-icon-v51-192.png" alt="">YourClips</strong><h1>'+(invited?'Você foi convidado para o YourClips':'Conteúdo compartilhado com você')+'</h1><p>'+(invited?'Crie uma nova conta gratuita pelo convite. O criador receberá apenas a contagem agregada de contas verificadas, sem recompensa.':'Alguém compartilhou '+noun+' do YourClips. Entre na plataforma para conferir. O link será preservado após o login, se o conteúdo estiver disponível para sua conta.')+'</p>'+sampleHtml+'<a href="'+sharedAuthPath('login',safe)+'">'+(invited?'Já tenho conta · Entrar':'Entrar e abrir conteúdo')+'</a>'+(open?'<a class="secondary" href="'+sharedAuthPath('register',safe)+'">Criar conta grátis · 18+</a>':'<p>Novos cadastros públicos estão pausados.</p>')+'<a class="back" href="/conheca">Conhecer o YourClips</a></main></html>',{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'; base-uri 'none'; frame-ancestors 'none'",'referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
}

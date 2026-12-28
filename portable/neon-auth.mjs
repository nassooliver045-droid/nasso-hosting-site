// Same-origin beta frontend, using managed Neon Auth. The application never stores passwords.
import {trustedMutation} from "./request-policy.mjs";
import {validEmail} from "./invite-policy.mjs";
export function createNeonBridge({origin,allowEmails,baseUrl,rateLimit=async()=>true,additionalAllowed=async()=>false,publicRegistration=async()=>false,recordRegistration=async()=>{}}){
 const allow=new Set(allowEmails), base=baseUrl.replace(/\/$/,'');
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const emailOf=x=>String(x??'').trim().toLowerCase().slice(0,254);
 const links='<p><a href="/auth/login">Entrar</a> · <a href="/auth/register">Criar conta</a> · <a href="/auth/forgot">Recuperar senha</a></p><p><a href="/termos">Termos</a> · <a href="/privacidade">Privacidade</a></p>';
 const headers=()=>new Headers({'cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; manifest-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'referrer-policy':'same-origin','x-content-type-options':'nosniff'});
 const page=(title,content,status=200,cookies=[])=>{const h=headers();h.set('content-type','text/html; charset=utf-8');for(const c of cookies)h.append('set-cookie',c);return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="theme-color" content="#101114"><title>'+esc(title)+' — Vértice</title><style>body{background:#101114;color:#f7f7f4;font:16px system-ui;margin:0;min-height:100vh;display:grid;place-items:center}main{width:min(430px,calc(100% - 32px));padding:24px;box-sizing:border-box;background:#191b20;border:1px solid #30343c;border-radius:16px}label{display:block;margin:16px 0}input{display:block;width:100%;box-sizing:border-box;margin:7px 0;background:#101114;color:white;border:1px solid #3a3d45;padding:12px;border-radius:9px;font:inherit}button{width:100%;background:#c9fa51;color:#101114;padding:12px;border:0;border-radius:9px;font:inherit;font-weight:750}a{color:#c9fa51}p{line-height:1.6}.brand{font-size:25px;font-weight:850;color:#c9fa51}</style><main><div class="brand">vértice.</div><h1>'+esc(title)+'</h1>'+content+'</main></html>',{status,headers:h})};
 const form=(kind,email='',open=false)=>'<form action="/auth/'+kind+'" method="post"><label>E-mail<input name="email" type="email" required value="'+esc(email)+'" autocomplete="email"></label>'+(['verify','reset'].includes(kind)?'<label>Código de verificação<input name="otp" required inputmode="numeric" autocomplete="one-time-code" maxlength="12"></label>':'')+(['login','register','reset'].includes(kind)?'<label>Senha<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="'+(kind==='login'?'current-password':'new-password')+'"></label>':'')+(kind==='register'&&open?'<label><input type="checkbox" name="adult" required style="display:inline;width:auto;margin-right:8px">Declaro ter 18 anos ou mais.</label><label><input type="checkbox" name="terms" required style="display:inline;width:auto;margin-right:8px">Li e aceito os <a href="/termos">termos de uso</a> e a <a href="/privacidade">política de privacidade</a>.</label>':'')+'<button>'+({login:'Entrar',register:'Cadastrar',verify:'Confirmar e-mail',resend:'Enviar código',forgot:'Enviar código',reset:'Alterar senha'}[kind])+'</button></form>';
 const cookies=r=>r.headers.getSetCookie().map(c=>c.replace(/;\s*Domain=[^;]+/ig,'').replace(/;\s*Path=[^;]+/ig,'; Path=/'));
 async function call(req,endpoint,data){const h=new Headers({origin,accept:'application/json'});if(data)h.set('content-type','application/json');const cookie=req.headers.get('cookie');if(cookie)h.set('cookie',cookie);const r=await fetch(base+'/'+endpoint,{method:data?'POST':'GET',headers:h,body:data?JSON.stringify(data):undefined,redirect:'manual',signal:AbortSignal.timeout(15000)});let value;try{value=await r.json()}catch{value=null};return {ok:r.ok,value,cookies:cookies(r)}}
 const redirect=(location,cs=[])=>{const h=headers();h.set('location',location);for(const c of cs)h.append('set-cookie',c);return new Response(null,{status:303,headers:h})};
 const allowed=async email=>allow.has(email)||await additionalAllowed(email);
 const valid=async u=>!!u&&u.emailVerified===true&&await allowed(emailOf(u.email));
 async function account(req){if(!req.headers.get('cookie'))return null;try{const r=await call(req,'get-session');const u=r.value?.user;return r.ok&&await valid(u)?{id:String(u.id),email:emailOf(u.email)}:null}catch{return null}}
 async function handle(req){
 const u=new URL(req.url),kind=u.pathname.slice(6);const open=kind==='register'&&await publicRegistration();
 if(req.method==='GET'){
  if(kind==='logout')return page('Sair da conta','<form action="/auth/logout" method="post"><button>Sair</button></form><p><a href="/">Cancelar</a></p>');
  if(['login','register','verify','resend','forgot','reset'].includes(kind))return page(({login:'Entrar',register:'Criar conta',verify:'Confirme seu e-mail',resend:'Reenviar código',forgot:'Recuperar senha',reset:'Nova senha'})[kind],(kind==='register'?(open?'<p>Cadastro gratuito e aberto a adultos. Confirme seu e-mail para entrar.</p>':'<p>Novos cadastros públicos estão pausados. Use seu e-mail autorizado.</p>'):'')+form(kind,'',open)+links);
  return page('Página não encontrada',links,404);
 }
 if(req.method!=='POST'||!trustedMutation(req.headers,origin))return page('Origem não autorizada',links,403);
 if(!['logout','login','register','verify','resend','forgot','reset'].includes(kind))return page('Página não encontrada',links,404);
 if(kind==='logout'){const r=await call(req,'sign-out',{});return redirect('/auth/login',r.cookies)}
 const f=await req.formData(),email=emailOf(f.get('email')),password=String(f.get('password')||''),otp=String(f.get('otp')||'');
 if(!validEmail(email))return page('E-mail inválido',form(kind,email,open)+links,400);
 if(!open&&!await allowed(email))return page('Acesso indisponível','<p>Crie sua conta pelo cadastro quando estiver disponível.</p>'+links,403);
 if(open&&(f.get('adult')!=='on'||f.get('terms')!=='on'))return page('Confirme as declarações','<p>Confirme que tem 18 anos ou mais e aceita os termos e a política de privacidade.</p>'+form(kind,email,true)+links,400);
 if(!await rateLimit(email,kind))return page('Aguarde um instante','<p>Muitas tentativas. Tente em um minuto.</p>'+links,429);
 if(['login','register','reset'].includes(kind)&&(password.length<12||password.length>128))return page('Senha inválida','<p>Use de 12 a 128 caracteres.</p>'+form(kind,email,open)+links,400);
 try{
  if(kind==='register'){const r=await call(req,'sign-up/email',{email,password,name:email.split('@')[0]});if(!r.ok)return page('Não foi possível cadastrar','<p>Verifique o cadastro ou tente entrar.</p>'+form('register',email,open)+links,400);if(open)await recordRegistration(email);return page('Confirme seu e-mail','<p>Digite o código enviado para seu e-mail.</p>'+form('verify',email)+'<p><a href="/auth/resend">Reenviar código</a></p>'+links,200,r.cookies)}
  if(kind==='resend'){const r=await call(req,'email-otp/send-verification-otp',{email,type:'email-verification'});return page('Confirme seu e-mail','<p>Se o cadastro existir, você receberá um código.</p>'+form('verify',email)+links,r.ok?200:400)}
  if(kind==='verify'){const r=await call(req,'email-otp/verify-email',{email,otp});return r.ok?page('E-mail confirmado','<p>Entre com sua senha.</p>'+form('login',email)+links,200,r.cookies):page('Código inválido','<p>Tente novamente ou solicite outro código.</p>'+form('verify',email)+'<p><a href="/auth/resend">Reenviar código</a></p>'+links,400)}
  if(kind==='login'){const r=await call(req,'sign-in/email',{email,password});if(r.ok&&await valid(r.value?.user))return redirect('/',r.cookies);return page('Não foi possível entrar','<p>Confira a senha e confirme seu e-mail.</p>'+form('login',email)+'<p><a href="/auth/verify">Confirmar e-mail</a> · <a href="/auth/resend">Reenviar código</a></p>'+links,401)}
  if(kind==='forgot'){const r=await call(req,'email-otp/request-password-reset',{email});return r.ok?page('Confira seu e-mail','<p>Digite o código recebido.</p>'+form('reset',email)+links):page('Envio indisponível','<p>Tente novamente mais tarde.</p>'+links,503)}
  if(kind==='reset'){const r=await call(req,'email-otp/reset-password',{email,otp,password});return r.ok?page('Senha alterada',form('login',email)+links):page('Não foi possível alterar','<p>Confira o código.</p>'+form('reset',email)+links,400)}
 }catch{return page('Serviço temporariamente indisponível',links,503)}
 return page('Página não encontrada',links,404);
 }
 return {handle,account};
}

// First steps use current account/feed state, with optional local dismissal.
function v15GuideKey(){return me?.id?'verticeGuideV15:'+me.id:null;}
function v15GuideHidden(){try{return !!v15GuideKey()&&localStorage.getItem(v15GuideKey())==='1';}catch{return false;}}
let v15ForceGuide=false;
function v15Guide(force=false){
 const showAll=force||v15ForceGuide;
 if(!me||profile?.status==='suspended')return '';
 if(!showAll&&v15GuideHidden())return '';
 const hasProfile=!!profile,interests=!!profile?.interests?.length,published=myVideos.some(v=>v.moderation_status==='published');
 if(!showAll&&hasProfile&&interests&&published)return '';
 const items=[
  {done:hasProfile,title:'Crie sua identidade',detail:'Nome, @ e apresentação.',action:'data-profile',button:hasProfile?'Editar perfil':'Criar perfil'},
  {done:interests,title:'Escolha seus interesses',detail:'Opcional · sem ativar histórico.',action:'data-profile',button:'Escolher assuntos'},
  {done:published,title:'Compartilhe uma história',detail:'Opcional · seu primeiro vídeo curto.',action:'data-upload',button:'Publicar vídeo'}
 ];
 return '<section class="v15-guide"><div class="v15-section-head"><div><h2>Primeiros passos</h2><p>Assista quando quiser e crie no seu ritmo.</p></div>'+(!force?'<button class="ghost" data-v15-dismiss>Ocultar guia</button>':'')+'</div><div class="v15-guide-grid">'+items.map(x=>'<article class="v15-task"><span class="v15-task-state '+(x.done?'done':'')+'">'+(x.done?'✓ Concluído':'Próximo passo')+'</span><h3>'+x.title+'</h3><p>'+x.detail+'</p><button class="ghost" '+x.action+'>'+x.button+'</button></article>').join('')+'</div><div class="v15-guide-foot"><button class="link" data-page="explore">Explorar vídeos</button><button class="link" data-page="community">Conhecer criadores fundadores</button></div></section>';
}
function v15DiscoveryData(rows,viewer){
 const visible=rows.filter(v=>!v.demo&&v.format==='short'&&v.moderation_status==='published'&&cats.includes(v.category));
 const counts=new Map();for(const v of visible)counts.set(v.category,(counts.get(v.category)||0)+1);
 const unique=new Map();for(const v of [...visible].sort((a,b)=>Number(!!a.followed)-Number(!!b.followed)||b.created_at-a.created_at)){if(v.owner!==viewer&&v.handle&&/^[a-z0-9_.]{3,24}$/.test(v.handle)&&!unique.has(v.handle))unique.set(v.handle,v);}
 return {topics:cats.filter(c=>counts.has(c)).map(c=>({category:c,count:counts.get(c)})),creators:[...unique.values()].slice(0,6)};
}
function v15Discover(){
 if(!feedReady)return '';
 const d=v15DiscoveryData(videos,me?.id);
 return (d.topics.length?'<section class="v15-discover"><div class="v15-section-head"><div><h2>Explore por assunto</h2><p>Vídeos disponíveis nesta seleção do feed.</p></div></div><div class="v15-topic-grid">'+d.topics.map(t=>'<button class="v15-topic '+(category===t.category?'selected':'')+'" data-category="'+esc(t.category)+'"><strong>'+esc(t.category)+'</strong><span>'+t.count+' '+(t.count===1?'vídeo':'vídeos')+'</span></button>').join('')+'</div></section>':'')+
 (d.creators.length?'<section class="v15-discover"><div class="v15-section-head"><div><h2>Criadores para conhecer</h2><p>Perfis com vídeos visíveis na seleção atual.</p></div></div><div class="v15-creator-grid">'+d.creators.map(v=>'<button class="account-tile v15-person" data-creator="'+esc(v.handle)+'">'+avatarV7(v,'miniavatar')+'<span><strong>'+esc(v.author||v.handle)+'</strong><small>@'+esc(v.handle)+' · '+esc(v.category)+'</small></span></button>').join('')+'</div></section>':'');
}
const v15Sources=['discord','whatsapp','instagram','youtube','tiktok','direct'];
function v15InviteText(source,origin){return 'Conheça o YourClips, comunidade brasileira de vídeos curtos. Confira a beta e as condições de acesso: '+origin+'/conheca?src='+(v15Sources.includes(source)?source:'direct');}
function v15ShareTools(){return '<div class="v15-share"><div><strong>Convide outros criadores</strong><p>Copie um convite para compartilhar por conta própria.</p></div><label class="v15-source"><span>Onde compartilhar?</span><select id="v15ShareSource"><option value="discord">Discord</option><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option><option value="direct">Outro / direto</option></select></label><button class="ghost" data-v15-copy>Copiar convite</button></div>';}
let v15FounderSeq=0;
async function loadV15Founder(){
 const slot=$('#v15Founder');if(!slot)return;
 const seq=++v15FounderSeq;slot.innerHTML='<p class="notice" role="status">Consultando sua participação…</p>';
 try{
  const state=await api('/v15/founder');if(seq!==v15FounderSeq||!slot.isConnected||page!=='community')return;
  slot.innerHTML='<section class="v15-founders"><div class="v15-section-head"><div><span class="v15-kicker">COMUNIDADE EM CONSTRUÇÃO</span><h2>Criadores fundadores</h2><p>Participe voluntariamente da beta, publique suas histórias e ajude a melhorar o YourClips.</p></div><span class="v15-task-state '+(state.joined?'done':'')+'">'+(state.joined?'Participação ativa':'Adesão opcional')+'</span></div><div class="v15-founders-actions"><a class="ghost" href="/feedback">Enviar sugestões</a><button class="ghost" data-upload>Publicar vídeo</button><button class="ghost" data-page="monetization">Conhecer Creator Program</button></div><p class="notice">A adesão é privada e separada do Creator Program. Não concede remuneração, selo público, aprovação comercial nem alcance garantido.</p>'+
  (state.joined?'<div class="v15-membership"><strong>Você participa desde '+new Date(state.joined_at).toLocaleDateString('pt-BR')+'</strong><button class="ghost" data-v15-leave>Sair do programa</button></div>':state.eligible?'<form id="v15JoinForm" class="v15-membership"><label><input type="checkbox" required name="acknowledge"> Quero participar voluntariamente, sem promessa de remuneração.</label><button class="primary" type="submit">Participar</button></form>':'<button class="ghost" data-profile>Crie ou regularize seu perfil</button>')+
  '<p class="notice" id="v15FounderStatus" role="status"></p>'+v15ShareTools()+'</section>';
  const form=$('#v15JoinForm');if(form)form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button');b.disabled=true;try{await api('/v15/founder',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({join:true,acknowledge:form.elements.acknowledge.checked})});if(slot.isConnected){toast('Participação registrada!');loadV15Founder();}}catch(err){if(slot.isConnected)$('#v15FounderStatus').textContent=err.message;}finally{b.disabled=false;}};
  const leave=slot.querySelector('[data-v15-leave]');if(leave)leave.onclick=async()=>{if(!confirm('Sair da comunidade de criadores fundadores? Isso não altera sua conta ou o Creator Program.'))return;leave.disabled=true;try{await api('/v15/founder',{method:'DELETE'});if(slot.isConnected){toast('Participação retirada.');loadV15Founder();}}catch(err){if(slot.isConnected)$('#v15FounderStatus').textContent=err.message;}finally{leave.disabled=false;}};
 }catch(e){if(seq===v15FounderSeq&&slot.isConnected)slot.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v15-retry>Tentar novamente</button>';}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-v15-dismiss],[data-v15-restore],[data-v15-copy],[data-v15-retry]');if(!b)return;e.preventDefault();
 if(b.hasAttribute('data-v15-dismiss')){v15ForceGuide=false;try{localStorage.setItem(v15GuideKey(),'1');}catch{}b.closest('.v15-guide')?.remove();return;}
 if(b.hasAttribute('data-v15-restore')){v15ForceGuide=true;try{localStorage.removeItem(v15GuideKey());}catch{}go('home');return;}
 if(b.hasAttribute('data-v15-retry')){loadV15Founder();return;}
 const message=v15InviteText($('#v15ShareSource')?.value,location.origin);
 try{await navigator.clipboard.writeText(message);toast('Convite copiado.');}catch{prompt('Copie o convite:',message);}
});

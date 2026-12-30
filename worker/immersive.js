// The active slide owns the only video element; other slides remain lightweight.
// Playback helpers are scoped to one session and cleaned up on close.
let cinema=null;
const cinemaIcons={
 up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 pause:'<path d="M9 5v14m6-14v14"/>',
 volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
 message:'<path d="M4 4h16v12H9l-5 4z"/>',
 auto:'<path d="M5 6v12l9-6zM19 5v14"/>'
};
const ci=n=>cinemaIcons[n]?'<svg viewBox="0 0 24 24" aria-hidden="true">'+cinemaIcons[n]+'</svg>':icon(n);
const pref=(key,fallback)=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}};
function setPref(key,val){try{localStorage.setItem(key,val)}catch{}}
function v27SeekTarget(current,duration,delta){if(![current,duration,delta].every(Number.isFinite)||duration<=0)return null;return Math.max(0,Math.min(duration,current+delta));}
function clock(s){if(!Number.isFinite(s)||s<0)return '0:00';return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')}
function playedSeconds(player){let seconds=0;for(let k=0;k<player.played.length;k++)seconds+=player.played.end(k)-player.played.start(k);return seconds;}
function cinemaPool(id){
 let pool;
 if(page==='community')pool=communityVideos.slice();
 else if(page==='following')pool=followingVideos.slice();
 else if(page==='saved')pool=savedVideos.slice();
 else if(page==='hashtag')pool=videos.filter(v=>v.hashtags?.includes(activeTag));
 else if(page==='explore'&&query)pool=searchResults.videos.slice();
 else if(page==='studio')pool=videos.filter(v=>v.owner===me?.id);
 else pool=page==='home'?feedVideos():videos;
 if(!pool.length&&!videos.length&&!FEATURES.shortsOnly)pool=samples;
 pool=(page==='explore'&&query?pool:filter(pool)).filter(v=>v.format==='short');
 if(!pool.some(v=>v.id===id)){const selected=[...videos,...communityVideos,...followingVideos,...savedVideos,...searchResults.videos,...samples].find(v=>v.id===id);if(selected)pool=[selected,...pool];}
 return [...new Map(pool.map(v=>[v.id,v])).values()];
}
function cinemaStop(){
 if(!cinema)return;
 const s=cinema; s.dead=true;
 if(s.frame)cancelAnimationFrame(s.frame);
 s.record?.(true);s.cleanPlayer?.();s.player?.pause();if(s.player){s.player.removeAttribute('src');s.player.load()}
 s.controller.abort();cinema=null;
}
function openImmersive(id){
 cinemaStop();stopPreviewLoading();const pool=cinemaPool(id);if(!pool.length)return;
 const start=pool.findIndex(v=>v.id===id);
 const watch=$('#watchDialog');watch.classList.add('immersive');watch.setAttribute('aria-label','Reprodução de vídeos curtos');
 const s={pool,index:-1,player:null,record:null,muted:pref('verticeMuted','1')!=='0',auto:pref('verticeAuto','0')==='1',repeat:pref('verticeRepeat','0')==='1'&&pref('verticeAuto','0')!=='1',speed:v8Speed(pref('verticeSpeed','1')),fit:pref('verticeFit','contain')==='cover'?'cover':'contain',controller:new AbortController(),dead:false,frame:0,commentOpen:false,wheelAt:0,signals:[],signaled:new Set(),visited:new Set(),cleanPlayer:null,commentsFor:null};cinema=s;
 $('#watchBody').innerHTML='<div class="cinema-head"><div class="cinema-brand"><span class="mark"></span><span class="brand-word">Your<span style="color:var(--green)">Clips</span></span></div><div class="cinema-context"><b>'+ (page==='home'&&feedMode==='recommended'?'Para você':'Modo imersivo') +'</b><span class="counter" id="cinemaCounter"></span></div><button class="cinema-close" data-close="watchDialog" aria-label="Sair do modo imersivo">'+ci('x')+' <span class="label">Voltar</span></button></div><div class="cinema-layout"><div class="cinema-stage"><div class="cinema-window"><div class="cinema-deck" id="cinemaDeck" tabindex="0" aria-label="Feed vertical de vídeos"></div><div class="cinema-overlay"><button class="cinema-button" id="cinemaAudio"></button><button class="cinema-button" id="cinemaAuto"></button><label class="v8-speed-control"><span class="sr-only">Velocidade</span><select class="cinema-button" id="cinemaSpeed" aria-label="Velocidade de reprodução"><option value="0.75">0,75×</option><option value="1">1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option><option value="2">2×</option></select></label><button class="cinema-button" id="cinemaRepeat" aria-label="Repetir vídeo">Repetir</button><button class="cinema-button v27-fit" id="v27Fit" aria-label="Alternar enquadramento">Ajustar</button></div><div class="cinema-progress" id="cinemaProgress"><button class="cinema-button" id="cinemaToggle" aria-label="Pausar ou reproduzir"></button><button class="cinema-button v27-seek" id="v27Back" aria-label="Voltar cinco segundos">−5s</button><button class="cinema-button v27-seek" id="v27Forward" aria-label="Avançar cinco segundos">+5s</button><span class="time" id="cinemaTime">0:00 / 0:00</span><div class="v11-seek-group"><input id="cinemaSeek" aria-label="Posição da reprodução" type="range" min="0" max="1000" value="0"><div class="v11-buffer-track" aria-hidden="true"><i id="v11Buffered"></i></div></div></div></div><div class="cinema-nav"><button class="cinema-button" id="cinemaPrev" aria-label="Vídeo anterior">'+ci('up')+'</button><small>Deslize</small><button class="cinema-button" id="cinemaNext" aria-label="Próximo vídeo">'+ci('down')+'</button></div></div><section class="cinema-info" aria-label="Detalhes e interações"><div id="cinemaAuthor"></div><div class="cinema-meta" id="cinemaMeta"></div><div class="cinema-actions" id="cinemaActions"></div><div id="cinemaExtra"></div><div class="cinema-comments" id="cinemaComments"><div class="cinema-comments-head"><h3 id="cinemaCommentsTitle">Comentários</h3><button class="cinema-button" id="cinemaCommentClose" aria-label="Fechar comentários">'+ci('x')+'</button></div><div class="cinema-comment-list" id="cinemaCommentList"></div><div id="replyContext" class="reply-context hidden"><span id="replyLabel"></span><button id="replyCancel" class="link">Cancelar</button></div><form class="cinema-comment-form" id="cinemaCommentForm"><input id="cinemaCommentText" required maxlength="500" placeholder="Escreva um comentário" aria-label="Escreva um comentário"><button type="submit" class="primary">Enviar</button></form></div></section></div>';
 const deck=$('#cinemaDeck');s.deck=deck;
 deck.innerHTML=pool.map((v,i)=>'<section class="cinema-slide" aria-label="'+esc(v.title)+'" data-cinema-slide="'+i+'">'+(v.demo?'<div class="cinema-poster pic c'+v.cover+'"><div class="cinema-preview"><strong>Prévia ilustrativa</strong></div></div>':'<div class="cinema-poster"></div>')+'</section>').join('');
 if(!watch.open)watch.showModal();
 function move(to,smooth=true){if(s.dead||to<0||to>=pool.length)return;deck.scrollTo({top:deck.clientHeight*to,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto'});if(!smooth)activate(to)}
 s.move=move;
 function setButtons(){
  $('#cinemaAudio').innerHTML=ci(s.muted?'mute':'volume')+' '+(s.muted?'Ativar som':'Silenciar');$('#cinemaAudio').setAttribute('aria-pressed',String(!s.muted));$('#cinemaAudio').disabled=!!s.pool[s.index]?.demo;
  $('#cinemaAuto').innerHTML=ci('auto')+' '+(s.auto?'Auto: sim':'Auto: não');$('#cinemaAuto').classList.toggle('is-on',s.auto);$('#cinemaAuto').setAttribute('aria-pressed',String(s.auto));
  $('#cinemaSpeed').value=String(s.speed);$('#cinemaSpeed').disabled=!!s.pool[s.index]?.demo;$('#cinemaRepeat').setAttribute('aria-pressed',String(s.repeat));$('#cinemaRepeat').classList.toggle('is-on',s.repeat);$('#cinemaRepeat').disabled=!!s.pool[s.index]?.demo;
  $('#v27Fit').textContent=s.fit==='cover'?'Inteiro':'Preencher';$('#v27Fit').setAttribute('aria-pressed',String(s.fit==='cover'));$('#v27Fit').disabled=!!s.pool[s.index]?.demo;
  $('#cinemaPrev').disabled=s.index<=0;$('#cinemaNext').disabled=s.index>=pool.length-1;
 }
 function setPlayButton(){const paused=!s.player||s.player.paused;$('#cinemaToggle').innerHTML=ci(paused?'play':'pause');$('#cinemaToggle').setAttribute('aria-label',paused?'Reproduzir':'Pausar');const btn=s.deck.querySelector('.cinema-slide[data-cinema-slide="'+s.index+'"] .cinema-play');if(btn){btn.classList.toggle('hidden',!paused);btn.innerHTML=ci('play');}}
 function progress(){if(!s.player)return;const p=s.player,d=p.duration;$('#cinemaTime').textContent=clock(p.currentTime)+' / '+clock(d);if(!$('#cinemaSeek').matches(':active'))$('#cinemaSeek').value=Number.isFinite(d)&&d>0?Math.round(p.currentTime/d*1000):0;$('#v11Buffered').style.width=(v11BufferedRatio(p.buffered,d,p.currentTime)*100)+'%';setPlayButton();}
 function jump(delta){if(!s.player)return;const target=v27SeekTarget(s.player.currentTime,s.player.duration,delta);if(target!==null){s.player.currentTime=target;progress();}}
 function playToggle(){if(!s.player)return;if(s.player.paused){s.player.play().catch(()=>setPlayButton())}else s.player.pause();}
 function activate(i){
  if(s.dead||s.index===i||i<0||i>=pool.length)return;
  if(s.record)s.record(true);
  const prior=pool[s.index];
  if(s.player&&prior&&!prior.demo&&prior.owner!==me?.id&&profile?.personalized&&!s.signaled.has(prior.id)&&i===s.index+1){
   const value=sessionSignal(playedSeconds(s.player),s.player.duration);
   if(value){s.signals.push({category:prior.category,owner:prior.owner,value});s.signaled.add(prior.id);}
  }
  s.cleanPlayer?.();
  // Keep the active item, immediate next item and already visited items in place.
  if(profile?.personalized&&page==='home'&&feedMode==='recommended'&&i===s.index+1&&s.signals.length){
   const slots=[];for(let k=i+2;k<Math.min(pool.length,i+12);k++)if(!s.visited.has(pool[k].id)&&k%4!==3)slots.push(k);
   const original=new Map(slots.map(k=>[pool[k].id,deck.children[k]]));
   const reordered=sessionTail(slots.map(k=>pool[k]),s.signals,true);
   const nodes=Array.from(deck.children);slots.forEach((k,n)=>{pool[k]=reordered[n];nodes[k]=original.get(reordered[n].id)});
   for(let k=i+2;k<nodes.length;k++){if(deck.children[k]!==nodes[k])deck.insertBefore(nodes[k],deck.children[k]);nodes[k].dataset.cinemaSlide=k;}
  }
  if(s.player){s.player.pause();s.player.removeAttribute('src');s.player.load();const old=deck.children[s.index];if(old)old.innerHTML='<div class="cinema-poster"></div>';}s.player=null;s.record=null;
  s.index=i;s.visited.add(pool[i].id);current=pool[i];const v=current;$('#cinemaCounter').textContent=(i+1)+' / '+pool.length;
  setButtons();renderCinemaInfo(s,v);
  const slide=deck.children[i],bar=$('#cinemaProgress');bar.classList.toggle('hidden',!!v.demo);$('#cinemaSeek').value=0;$('#v11Buffered').style.width='0%';$('#cinemaTime').textContent='0:00 / 0:00';
  if(v.demo){$('#cinemaAudio').disabled=true;return;}
  const player=document.createElement('video');const saveData=previewEconomy||navigator.connection?.saveData||['slow-2g','2g'].includes(navigator.connection?.effectiveType);if(v.cover_version)player.poster='/api/v8/cover/'+encodeURIComponent(v.id)+'?v='+encodeURIComponent(v.cover_version);player.dataset.captionStyle=v11CaptionStyle(pref('verticeCaptionStyle','normal'));player.src='/api/videos/'+v.id+'/media';player.preload=saveData||navigator.connection?.effectiveType==='3g'?'metadata':'auto';player.playsInline=true;player.style.objectFit=s.fit;player.muted=s.muted;player.defaultPlaybackRate=s.speed;player.playbackRate=s.speed;player.loop=s.repeat;player.setAttribute('aria-label','Vídeo: '+v.title);player.disablePictureInPicture=true;slide.replaceChildren(player);if(v.has_captions){const t=document.createElement('track');t.kind='captions';t.label='Português';t.srclang='pt';t.src='/api/v6/captions/'+v.id;player.append(t);t.track.mode='hidden';}
  const play=document.createElement('button');play.className='cinema-play';play.innerHTML=ci('play');play.setAttribute('aria-label','Reproduzir vídeo');slide.append(play);s.player=player;const detail=document.createElement('span');detail.className='v11-playback-detail hidden';slide.append(detail);
  const buffering=document.createElement('div');buffering.className='cinema-buffer hidden';buffering.setAttribute('role','status');buffering.innerHTML='<span class="cinema-spinner" aria-hidden="true"></span><span>Carregando vídeo…</span>';slide.append(buffering);
  let bufferTimer,slowTimer,cleaned=false;
  const hideBuffer=()=>{clearTimeout(bufferTimer);clearTimeout(slowTimer);slowTimer=null;buffering.classList.add('hidden')};
  function retryOverlay(message){if(cleaned||s.player!==player||s.dead)return;hideBuffer();slide.querySelector('.cinema-error')?.remove();const at=Number.isFinite(player.currentTime)?player.currentTime:0;const error=document.createElement('div');error.className='cinema-error';error.innerHTML='<div><strong>'+esc(message)+'</strong><p class="notice">Tente retomar deste ponto ou deslize para o próximo vídeo.</p><button class="ghost">Tentar novamente</button></div>';error.querySelector('button').onclick=()=>{if(cleaned)return;if(navigator.onLine===false){toast('Sem conexão. Tente novamente quando a internet voltar.');return;}error.remove();player.addEventListener('loadedmetadata',()=>{if(!cleaned&&at>0&&Number.isFinite(player.duration))player.currentTime=Math.min(at,Math.max(0,player.duration-.1));},{once:true});player.src='/api/videos/'+v.id+'/media';player.load();player.play().catch(()=>{});};slide.append(error);}
  const showBuffer=()=>{clearTimeout(bufferTimer);bufferTimer=setTimeout(()=>{if(!cleaned&&s.player===player&&!player.paused)buffering.classList.remove('hidden')},350);if(!slowTimer)slowTimer=setTimeout(()=>{if(!cleaned&&s.player===player&&!player.paused&&player.readyState<3)retryOverlay('A conexão está demorando para carregar o vídeo.');else slowTimer=null;},12000)};
  s.cleanPlayer=()=>{cleaned=true;hideBuffer()};
  for(const event of ['waiting','stalled','seeking','loadstart'])player.addEventListener(event,showBuffer);
  for(const event of ['playing','canplay','pause','error','ended'])player.addEventListener(event,hideBuffer);player.addEventListener('playing',()=>slide.querySelector('.cinema-error')?.remove());
  let counted=false,countInFlight=false,attempts=0,lastSent=0,token=null,readyAt=0,tokenTimer=0;
  const cleanBuffer=s.cleanPlayer;s.cleanPlayer=()=>{cleanBuffer();clearTimeout(tokenTimer);};
  if(profile?.status==='active'&&v.owner!==me?.id){
   api('/videos/'+v.id+'/playback',{method:'POST'}).then(r=>{if(cleaned||!r.token)return;token=r.token;readyAt=performance.now()+Number(r.min_wait_ms||1600)+50;record()}).catch(()=>{});
  }
  function record(force=false){const seconds=playedSeconds(player),duration=player.duration;if(token&&!counted&&!countInFlight&&attempts<2&&(seconds>=2||(player.ended&&seconds>=duration*.8))){
   const delay=readyAt-performance.now();if(delay>0){if(!cleaned){clearTimeout(tokenTimer);tokenTimer=setTimeout(()=>record(true),delay+10)}}else{countInFlight=true;attempts++;trackWatch(api('/videos/'+v.id+'/view',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token}),keepalive:true}).then(()=>{counted=true}).finally(()=>{countInFlight=false}));}
  }if(!profile?.personalized||!Number.isFinite(duration)||duration<=0||seconds<=lastSent||(!force&&seconds-lastSent<8))return;if(seconds>=.75||seconds/duration>=.8){lastSent=seconds;trackWatch(api('/videos/'+v.id+'/watch',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({seconds,duration}),keepalive:true}));}}
  s.record=record;
  player.addEventListener('timeupdate',()=>{if(s.player===player){record();progress()}});
  const resolution=()=>{if(s.player!==player||!player.videoWidth||!player.videoHeight)return;detail.textContent=player.videoWidth+'×'+player.videoHeight;detail.classList.remove('hidden');};player.addEventListener('loadedmetadata',()=>{if(s.player===player){progress();resolution()}});player.addEventListener('resize',resolution);player.addEventListener('progress',()=>{if(s.player===player)progress()});
  player.addEventListener('pause',()=>{record(true);if(s.player===player)setPlayButton()});
  player.addEventListener('play',()=>{slide.querySelector('.cinema-end')?.remove();if(s.player===player)setPlayButton()});
  player.addEventListener('ended',()=>{record(true);if(s.player===player){if(s.auto&&i<pool.length-1)move(i+1);else{setPlayButton();if(i===pool.length-1){const end=document.createElement('div');end.className='cinema-end';end.innerHTML='<span>Você chegou ao fim deste feed.</span><button class="ghost">Voltar ao início</button>';end.querySelector('button').onclick=()=>$('#watchDialog').close();slide.querySelector('.cinema-end')?.remove();slide.append(end)}}}});
  player.addEventListener('error',()=>retryOverlay('Não foi possível reproduzir este vídeo.'));
  let pointer=null;player.addEventListener('pointerdown',e=>{pointer=[e.clientX,e.clientY]});player.addEventListener('click',e=>{if(pointer&&Math.abs(e.clientY-pointer[1])+Math.abs(e.clientX-pointer[0])>12)return;playToggle()});play.onclick=playToggle;
  player.play().catch(()=>setPlayButton());setPlayButton();
 }
 $('#cinemaPrev').onclick=()=>move(s.index-1);$('#cinemaNext').onclick=()=>move(s.index+1);
 $('#cinemaAudio').onclick=()=>{s.muted=!s.muted;setPref('verticeMuted',s.muted?'1':'0');if(s.player)s.player.muted=s.muted;setButtons();};
 $('#cinemaAuto').onclick=()=>{s.auto=!s.auto;if(s.auto){s.repeat=false;setPref('verticeRepeat','0');if(s.player)s.player.loop=false;}setPref('verticeAuto',s.auto?'1':'0');setButtons()};
 $('#cinemaSpeed').onchange=e=>{s.speed=v8Speed(e.target.value);setPref('verticeSpeed',String(s.speed));if(s.player){s.player.defaultPlaybackRate=s.speed;s.player.playbackRate=s.speed;}setButtons();};
 $('#cinemaRepeat').onclick=()=>{s.repeat=!s.repeat;if(s.repeat){s.auto=false;setPref('verticeAuto','0');}setPref('verticeRepeat',s.repeat?'1':'0');if(s.player){s.player.loop=s.repeat;if(s.repeat&&s.player.ended)s.player.play().catch(()=>{});}setButtons();};
 $('#v27Back').onclick=()=>jump(-5);$('#v27Forward').onclick=()=>jump(5);$('#v27Fit').onclick=()=>{s.fit=s.fit==='contain'?'cover':'contain';setPref('verticeFit',s.fit);if(s.player)s.player.style.objectFit=s.fit;setButtons();};
 $('#cinemaToggle').onclick=playToggle;$('#cinemaSeek').oninput=e=>{if(s.player&&Number.isFinite(s.player.duration))$('#cinemaTime').textContent=clock(Number(e.target.value)/1000*s.player.duration)+' / '+clock(s.player.duration)};$('#cinemaSeek').onchange=e=>{if(s.player&&Number.isFinite(s.player.duration))s.player.currentTime=Number(e.target.value)/1000*s.player.duration};
 $('#cinemaCommentClose').onclick=()=>{$('#cinemaComments').classList.remove('mobile-open');s.commentOpen=false;};
 deck.addEventListener('scroll',()=>{if(s.frame)return;s.frame=requestAnimationFrame(()=>{s.frame=0;const n=Math.round(deck.scrollTop/Math.max(1,deck.clientHeight));if(n!==s.index)activate(Math.max(0,Math.min(pool.length-1,n)));});},{passive:true,signal:s.controller.signal});
 deck.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)<Math.abs(e.deltaX)||Math.abs(e.deltaY)<2)return;e.preventDefault();if(Date.now()-s.wheelAt<500)return;s.wheelAt=Date.now();move(s.index+(e.deltaY>0?1:-1));},{passive:false,signal:s.controller.signal});
 document.addEventListener('keydown',e=>{if(s.dead||['INPUT','TEXTAREA','VIDEO','SELECT'].includes(e.target.tagName))return;if(e.key==='ArrowDown'||e.key==='PageDown'){e.preventDefault();move(s.index+1)}else if(e.key==='ArrowUp'||e.key==='PageUp'){e.preventDefault();move(s.index-1)}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(e.key==='ArrowLeft'?-5:5)}else if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();playToggle()}},{signal:s.controller.signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){s.record?.(true);s.player?.pause()}},{signal:s.controller.signal});
 window.addEventListener('offline',()=>{if(s.dead||!s.player)return;s.record?.(true);s.player.pause();toast('Sem conexão. Retome o vídeo quando a rede voltar.');},{signal:s.controller.signal});
 const resize=new ResizeObserver(()=>{if(!s.dead&&s.index>=0)deck.scrollTop=deck.clientHeight*s.index;});resize.observe(deck);s.controller.signal.addEventListener('abort',()=>resize.disconnect());
 move(Math.max(0,start),false);requestAnimationFrame(()=>{if(!s.dead){deck.scrollTop=deck.clientHeight*s.index;deck.focus({preventScroll:true});}});
}
const countLabel=(n,singular,plural)=>Number(n||0).toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1})+' '+(n===1?singular:plural);
function cinemaAction(id,label,ic,active=false,disabled=false){return '<button id="'+id+'" class="cinema-action '+(active?'is-on':'')+'" '+(disabled?'disabled':'')+' aria-label="'+esc(label)+'"'+(['cinemaLike','cinemaSave'].includes(id)?' aria-pressed="'+String(active)+'"':'')+'>'+ci(ic)+'<strong>'+esc(label)+'</strong></button>'}
async function cinemaLoadComments(s,v){
 if(v.demo)return;s.commentsFor=v.id;
 try{const data=await api('/videos/'+v.id+'/comments');if(cinema!==s||s.pool[s.index]?.id!==v.id)return;const list=$('#cinemaCommentList'),roots=data.comments.filter(c=>!c.parent_id),replies=new Map();
 for(const c of data.comments)if(c.parent_id){if(!replies.has(c.parent_id))replies.set(c.parent_id,[]);replies.get(c.parent_id).push(c);}
 const card=(c,reply=false)=>'<div class="comment '+(reply?'comment-reply':'')+'">'+(c.pinned?'<small class="v7-pin-note">Fixado pelo criador</small>':'')+'<strong>'+esc(c.author)+'</strong><p>'+v19CommentMarkup(c.body)+'</p><div class="row">'+(!reply?(data.comments_open?'<button class="link" data-reply="'+esc(c.id)+'">Responder</button>':'')+(v.owner===me?.id?'<button class="link" data-v7-comment-pin="'+(c.pinned?'remove':esc(c.id))+'">'+(c.pinned?'Desafixar':'Fixar comentário')+'</button>':'')+(v.owner===me?.id?'<button class="link" data-v6-reply="'+esc(c.id)+'">Responder em vídeo</button>':'')+(c.video_reply?'<button class="link" data-watch="'+esc(c.video_reply)+'">Ver resposta em vídeo</button>':''):'')+(v.owner===me?.id?'<button class="link" data-v19-hide="'+esc(c.id)+'" data-v19-video="'+esc(v.id)+'">Ocultar comentário</button>':'')+'<button class="link" data-report-type="comment" data-report-id="'+esc(c.id)+'">Denunciar</button></div></div>';
 v.comments_open=data.comments_open?1:0;const composer=$('#cinemaCommentForm');composer.querySelector('#cinemaCommentText').disabled=!data.comments_open;composer.querySelector('button').disabled=!data.comments_open;composer.querySelector('#cinemaCommentText').placeholder=data.comments_open?'Escreva um comentário':'Comentários desativados pelo criador';
 list.innerHTML=roots.length?roots.map(c=>card(c)+(replies.get(c.id)||[]).slice().reverse().map(r=>card(r,true)).join('')).join(''):'<p class="notice">Seja o primeiro a comentar.</p>';
 list.onclick=e=>{const b=e.target.closest('[data-reply]');if(!b)return;const c=roots.find(x=>x.id===b.dataset.reply);if(!c)return;s.replyTo=c.id;$('#replyLabel').textContent='Respondendo a '+c.author;$('#replyContext').classList.remove('hidden');$('#cinemaCommentText').focus();};$('#cinemaCommentsTitle').textContent='Comentários ('+data.comments.length+')';}catch(e){if(cinema===s&&s.pool[s.index]?.id===v.id){s.commentsFor=null;$('#cinemaCommentList').textContent=e.message+' Feche e abra os comentários para tentar novamente.';}}
}
function renderCinemaInfo(s,v){
 const alive=()=>cinema===s&&s.pool[s.index]?.id===v.id;
 const name=v.author||'Criador',author=v.handle?'<button class="author-link" data-creator="'+esc(v.handle)+'">'+esc(name)+'</button><small>@'+esc(v.handle)+'</small>':'<strong>'+esc(name)+'</strong><small>'+esc(v.category)+'</small>';
 $('#cinemaAuthor').innerHTML='<div class="cinema-author">'+avatarV7({...v,display_name:name},'miniavatar')+'<div class="cinema-authname">'+author+'</div>'+(!v.demo&&v.owner!==me?.id?'<button id="cinemaFollow" class="cinema-button follow '+(v.followed?'is-on':'')+'">'+(v.followed?'Seguindo':'Seguir')+'</button>':'')+'</div>';
 $('#cinemaMeta').innerHTML='<h2>'+esc(v.title)+'</h2><div class="subtle">'+esc(v.category)+(v.demo?' · Ilustrativo':' · '+(v.views||0)+' visualizações')+'</div>'+(v.description?'<p>'+esc(v.description)+'</p>':'')+videoTagChips(v);
 const actions=$('#cinemaActions');actions.innerHTML=cinemaAction('cinemaLike',v.demo?'Curtir':countLabel(v.likes,'curtida','curtidas'),'heart',!!v.liked,!!v.demo)+cinemaAction('cinemaComment',v.demo?'Comentar':countLabel(v.comments,'comentário','comentários'),'message',false,!!v.demo)+cinemaAction('cinemaSave',saved.includes(v.id)?'Salvo':'Salvar','bookmark',saved.includes(v.id),!!v.demo)+cinemaAction('cinemaShare','Compartilhar','share',false,!!v.demo);
 $('#cinemaExtra').innerHTML=v.demo?'<div class="cinema-demo-note">Este exemplo é uma imagem ilustrativa, não um vídeo.<br><button class="link" id="cinemaPublish">Publicar seu primeiro vídeo</button></div>':((profile?.personalized?'<button class="cinema-dismiss" id="cinemaDismiss">Não tenho interesse</button>':'')+(v.owner!==me?.id?'<button class="cinema-dismiss" id="cinemaReport" style="margin-left:12px">Denunciar vídeo</button>':''));
 $('#cinemaComments').classList.toggle('hidden',!!v.demo);$('#cinemaComments').classList.remove('mobile-open');s.commentOpen=false;s.commentsFor=null;s.replyTo=null;$('#replyContext').classList.add('hidden');$('#replyCancel').onclick=()=>{s.replyTo=null;$('#replyContext').classList.add('hidden');};$('#cinemaCommentText').value='';$('#cinemaCommentText').disabled=v.comments_open===0;$('#cinemaCommentText').placeholder=v.comments_open===0?'Comentários desativados pelo criador':'Escreva um comentário';$('#cinemaCommentForm').querySelector('button').disabled=v.comments_open===0;$('#cinemaCommentsTitle').textContent='Comentários';$('#cinemaCommentList').innerHTML='<p class="notice">Carregando comentários…</p>';
 $('#cinemaSave').onclick=async()=>{const b=$('#cinemaSave');b.disabled=true;try{if(await toggleSaved(v)&&alive()){b.classList.toggle('is-on',saved.includes(v.id));b.setAttribute('aria-pressed',String(saved.includes(v.id)));b.querySelector('strong').textContent=saved.includes(v.id)?'Salvo':'Salvar';b.setAttribute('aria-label',b.querySelector('strong').textContent)}}catch(e){toast(e.message)}finally{b.disabled=false}};
 if(!v.demo){wireV6Cinema(s,v,alive);if(v.has_poll||v.owner===me?.id)mountV38Poll(v,alive);}
 if(v.demo){$('#cinemaPublish').onclick=()=>{$('#watchDialog').close();openUpload()};return;}
 if($('#cinemaFollow'))$('#cinemaFollow').onclick=async()=>{const b=$('#cinemaFollow');b.disabled=true;try{const r=await api('/videos/'+v.id+'/follow',{method:'POST'});for(const x of videos)if(x.owner===v.owner)x.followed=r.followed;v.followed=r.followed;if(alive()){b.textContent=r.followed?'Seguindo':'Seguir';b.classList.toggle('is-on',r.followed)}}catch(e){toast(e.message)}finally{b.disabled=false}};
 $('#cinemaLike').onclick=async()=>{const b=$('#cinemaLike');b.disabled=true;try{const r=await api('/videos/'+v.id+'/like',{method:'POST'});v.liked=r.liked;v.likes=Math.max(0,(v.likes||0)+(r.liked?1:-1));if(alive()){b.classList.toggle('is-on',v.liked);b.setAttribute('aria-pressed',String(v.liked));b.querySelector('strong').textContent=countLabel(v.likes,'curtida','curtidas');b.setAttribute('aria-label',b.querySelector('strong').textContent)}}catch(e){toast(e.message)}finally{b.disabled=false}};
 $('#cinemaComment').onclick=()=>{if(matchMedia('(max-width:720px)').matches){s.commentOpen=!s.commentOpen;$('#cinemaComments').classList.toggle('mobile-open',s.commentOpen);if(s.commentOpen&&s.commentsFor!==v.id)cinemaLoadComments(s,v)}else{if(s.commentsFor!==v.id)cinemaLoadComments(s,v);$('#cinemaCommentText').focus();}};
 $('#cinemaShare').onclick=async()=>{const url=location.origin+'/?v='+v.id;try{if(navigator.share)await navigator.share({title:v.title,url});else{await navigator.clipboard.writeText(url);toast('Link copiado! Qualquer adulto pode criar uma conta no YourClips.')}}catch(e){if(e.name!=='AbortError')prompt('Copie o link:',url)}};
 if($('#cinemaReport'))$('#cinemaReport').onclick=()=>openReport('video',v.id,v.title);
 if($('#cinemaDismiss'))$('#cinemaDismiss').onclick=async()=>{try{await api('/videos/'+v.id+'/dismiss',{method:'POST'});if(alive()){recommended=recommended.filter(id=>id!==v.id);discovery=discovery.filter(id=>id!==v.id);if(page==='home'&&['recommended','discovery'].includes(feedMode)&&s.index<s.pool.length-1){const idx=s.index;const nextId=s.pool[idx+1].id;openImmersive(nextId);}else $('#watchDialog').close();toast('Removido das suas recomendações.')}}catch(e){toast(e.message)}};
 $('#cinemaCommentForm').onsubmit=async e=>{e.preventDefault();const text=$('#cinemaCommentText'),body=text.value.trim();if(!body)return;const b=e.target.querySelector('button');b.disabled=true;try{await api('/videos/'+v.id+'/comments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({body,parent_id:s.replyTo||null})});v.comments=(v.comments||0)+1;if(alive()){text.value='';s.replyTo=null;$('#replyContext').classList.add('hidden');$('#cinemaComment strong').textContent=countLabel(v.comments,'comentário','comentários');$('#cinemaComment').setAttribute('aria-label',$('#cinemaComment strong').textContent);cinemaLoadComments(s,v);}}catch(err){toast(err.message)}finally{if(alive())b.disabled=v.comments_open===0}};
 if(!matchMedia('(max-width:720px)').matches)cinemaLoadComments(s,v);
}

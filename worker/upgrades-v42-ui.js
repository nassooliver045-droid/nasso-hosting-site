async function mountV38Poll(v,alive){
 const slot=document.createElement('section');slot.className='v42-poll';slot.setAttribute('aria-live','polite');$('#cinemaMeta').append(slot);
 const path='/videos/'+v.id+'/poll';let busy=false;
 async function send(method,data){
  if(busy||!alive())return;busy=true;for(const b of slot.querySelectorAll('button'))b.disabled=true;
  try{const opts=method==='GET'?{}:{method,headers:{'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})};const r=await api(path,opts);if(alive()&&slot.isConnected){v.has_poll=!!r.poll;render(r);}}
  catch(e){if(alive()&&slot.isConnected){const note=slot.querySelector('.v42-poll-status');if(note)note.textContent=e.message;else slot.textContent=e.message;}}
  finally{busy=false;for(const b of slot.querySelectorAll('button:not([data-v42-fixed])'))b.disabled=false;}
 }
 function render(r){
  const q=r.poll;
  if(!q){slot.innerHTML=r.owner?'<details><summary>Criar enquete neste vídeo</summary><form class="v42-poll-form"><label>Pergunta<input name="question" required maxlength="140" minlength="3"></label><label>Opção 1<input name="a" required maxlength="60"></label><label>Opção 2<input name="b" required maxlength="60"></label><button class="primary">Publicar enquete</button></form><p class="notice">Visível para quem pode assistir a este vídeo. Um voto por conta; o voto pode ser alterado até encerrar.</p><div class="v42-poll-status"></div></details>':'';const form=slot.querySelector('form');if(form)form.onsubmit=e=>{e.preventDefault();send('PUT',{question:form.elements.question.value,options:[form.elements.a.value,form.elements.b.value]});};return;}
  const total=q.counts?q.counts.reduce((a,b)=>a+b,0):0;
  slot.innerHTML='<h3>'+esc(q.question)+'</h3><p class="notice">'+(q.closed?'Enquete encerrada':r.owner?'Sua enquete · votação aberta':'Vote ou altere sua escolha')+'</p><div class="v42-poll-options">'+q.options.map((label,i)=>'<button class="ghost '+(q.mine===i?'v42-selected':'')+'" data-v42-vote="'+i+'" '+(q.closed||r.owner?'disabled data-v42-fixed':'')+' aria-pressed="'+(q.mine===i)+'"><span>'+esc(label)+(q.mine===i?' ✓':'')+'</span>'+(q.counts?'<b>'+q.counts[i]+' · '+(total?Math.round(q.counts[i]*100/total):0)+'%</b>':'')+'</button>').join('')+'</div>'+(q.counts?'<p class="notice">'+total+' voto(s) de contas ativas.</p>':'<p class="notice">Resultados disponíveis após votar ou encerrar.</p>')+(r.owner?'<div class="row">'+(!q.closed?'<button class="ghost" data-v42-close>Encerrar votação</button>':'')+'<button class="ghost" data-v42-remove>Remover enquete</button></div>':'')+'<div class="v42-poll-status" role="status"></div>';
  slot.querySelectorAll('[data-v42-vote]').forEach(b=>b.onclick=()=>send('POST',{choice:Number(b.dataset.v42Vote)}));
  const close=slot.querySelector('[data-v42-close]'),remove=slot.querySelector('[data-v42-remove]');if(close)close.onclick=()=>{if(confirm('Encerrar a votação? Não será possível reabri-la.'))send('PATCH')};if(remove)remove.onclick=()=>{if(confirm('Remover a enquete e seus votos?'))send('DELETE')};
 }
 slot.textContent='Carregando enquete…';await send('GET');
}
async function loadV39Reach(){
 const slot=$('#v39Reach');if(!slot)return;slot.textContent='Carregando alcance recente…';
 try{const d=await api('/studio/reach');if(!slot.isConnected||page!=='studio')return;const metric=n=>n===null?'Menos de 5':formatMetric(n);
 slot.innerHTML='<div class="sechead"><h2>Alcance recente</h2><button class="ghost" data-v39-retry>Atualizar</button></div><p class="notice">'+esc(d.scope)+'</p><div class="v42-reach-total"><b>'+metric(d.reach)+'</b><small>Contas distintas na janela</small></div><div class="v42-reach-list">'+d.items.map(x=>'<div><span>'+esc(x.title)+'</span><b>'+metric(x.reach)+'</b></div>').join('')+'</div><p class="notice">Números abaixo de cinco são ocultados para proteger a privacidade. A soma dos vídeos não representa o alcance total.</p>';
 }catch(e){if(slot.isConnected)slot.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v39-retry>Tentar novamente</button>';}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-v39-retry]'))loadV39Reach()});

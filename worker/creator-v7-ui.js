function avatarV7(p,cls='profile-avatar'){
 const name=p.display_name||p.author||'Criador',fallback=esc(name[0].toUpperCase());
 const img=p.avatar_version&&p.handle?'<img src="/api/v7/avatar/'+encodeURIComponent(p.handle)+'?v='+encodeURIComponent(p.avatar_version)+'" alt="" decoding="async" loading="lazy">':'';
 return '<span class="'+cls+' v7-avatar"><span>'+fallback+'</span>'+img+'</span>';
}
function updateOwnAvatarV7(){
 const b=$('#profile');if(b&&profile){const key=profile.handle+'|'+profile.display_name+'|'+(profile.avatar_version||'');if(b.dataset.avatarKey===key)return;b.dataset.avatarKey=key;b.innerHTML=avatarV7(profile,'v7-top-photo');b.title='@'+profile.handle;}
}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.closest('.v7-avatar'))e.target.remove()},true);
function showAvatarV7(){
 if(!profile||profile.status!=='active'){toast('Crie um perfil ativo primeiro.');return;}
 let d=$('#v7AvatarDialog');if(!d){d=document.createElement('dialog');d.id='v7AvatarDialog';document.body.append(d);}
 d.innerHTML='<div class="dtop"><h2>Foto de perfil</h2><button data-close="v7AvatarDialog" aria-label="Fechar">'+icon('x')+'</button></div><section class="v7-dialog"><div class="v7-avatar-preview">'+avatarV7(profile)+'</div><label class="field">Selecionar foto<input type="file" id="v7Photo" accept="image/jpeg,image/png,image/webp"></label><p class="notice">A imagem será recortada no centro, reduzida a 256 × 256 e ficará visível aos usuários do YourClips. Metadados são removidos.</p><div class="row"><button class="primary" id="v7PhotoSave" disabled>Salvar foto</button><button class="ghost danger" id="v7PhotoRemove" '+(!profile.avatar_version?'disabled':'')+'>Remover foto</button></div><p id="v7PhotoStatus" class="notice" role="status"></p></section>';
 if(!d.open)d.showModal();let jpeg=null,seq=0;
 $('#v7Photo').onchange=async e=>{const f=e.target.files[0],n=++seq;const b=$('#v7PhotoSave');b.disabled=true;jpeg=null;if(!f)return;if(f.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type)){$('#v7PhotoStatus').textContent='Escolha JPEG, PNG ou WebP de até 10 MB.';return;}let url=URL.createObjectURL(f);
 try{const im=new Image();im.src=url;await im.decode();if(n!==seq||!d.open)return;if(!im.naturalWidth||!im.naturalHeight||im.naturalWidth*im.naturalHeight>30000000)throw Error('Imagem muito grande.');const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#202729';ctx.fillRect(0,0,256,256);const size=Math.min(im.naturalWidth,im.naturalHeight);ctx.drawImage(im,(im.naturalWidth-size)/2,(im.naturalHeight-size)/2,size,size,0,0,256,256);let str=c.toDataURL('image/jpeg',.82);if(str.length>80000)str=c.toDataURL('image/jpeg',.55);if(str.length>80000)throw Error('Foto acima do limite.');jpeg=str.split(',')[1];const prev=d.querySelector('.v7-avatar-preview');prev.replaceChildren(c);$('#v7PhotoStatus').textContent='Prévia pronta.';b.disabled=false;}catch(err){if(n===seq&&d.open)$('#v7PhotoStatus').textContent=err.message||'Não foi possível ler a imagem.';}finally{URL.revokeObjectURL(url);}};
 const persist=async remove=>{if(remove&&!confirm('Remover sua foto de perfil?'))return;if(!remove&&!jpeg)return;const save=$('#v7PhotoSave'),del=$('#v7PhotoRemove');save.disabled=del.disabled=true;try{const data=await api('/v7/avatar',remove?{method:'DELETE'}:v6JSON('PUT',{jpeg}));profile.avatar_version=data.avatar_version;updateOwnAvatarV7();d.close();toast(remove?'Foto removida.':'Foto atualizada!');if(page==='account')render();if($('#creatorDialog').open)openCreator(profile.handle);refresh()}catch(e){$('#v7PhotoStatus').textContent=e.message}finally{save.disabled=!jpeg;del.disabled=!profile.avatar_version;}};
 $('#v7PhotoSave').onclick=()=>persist(false);$('#v7PhotoRemove').onclick=()=>persist(true);
}
function editVideoV7(id){
 const v=myVideos.find(v=>v.id===id);if(!v)return;
 let d=$('#v7EditDialog');if(!d){d=document.createElement('dialog');d.id='v7EditDialog';document.body.append(d);}
 d.innerHTML='<div class="dtop"><h2>Editar publicação</h2><button data-close="v7EditDialog" aria-label="Fechar">'+icon('x')+'</button></div><form id="v7DetailsForm" class="v7-dialog"><label class="field">Título<input name="title" required maxlength="120" value="'+esc(v.title)+'"></label><label class="field">Descrição<textarea name="description" maxlength="1500" rows="4">'+esc(v.description||'')+'</textarea></label><label class="field">Categoria<select name="category">'+cats.map(c=>'<option '+(v.category===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label><label class="row"><input type="checkbox" name="comments" '+(v.comments_open!==0?'checked':'')+'> Permitir novos comentários</label><p class="notice">Comentários existentes permanecem visíveis. O vídeo, as curtidas e as visualizações não serão alterados.</p><button type="submit" class="primary">Salvar alterações</button><p id="v7DetailsStatus" class="notice" role="status"></p></form><section class="v7-dialog v7-pin-panel"><h3>Fixar no perfil</h3><p class="notice">Até três vídeos publicados em destaque.</p><div class="row"><select id="v7PinSlot" aria-label="Posição do vídeo"><option value="">Não fixado</option>'+[1,2,3].map(n=>'<option value="'+n+'" '+(v.pin_slot===n?'selected':'')+'>Destaque '+n+'</option>').join('')+'</select><button class="ghost" id="v7PinSave">Salvar posição</button></div><p id="v7PinStatus" class="notice" role="status"></p></section>';
 d.showModal();$('#v7DetailsForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const data=await api('/v7/details/'+id,v6JSON('PUT',{title:f.elements.title.value,description:f.elements.description.value,category:f.elements.category.value,comments_open:f.elements.comments.checked}));Object.assign(v,data);$('#v7DetailsStatus').textContent='Alterações salvas.';toast('Publicação atualizada.');refresh();}catch(err){$('#v7DetailsStatus').textContent=err.message;}finally{b.disabled=false;}};
 $('#v7PinSave').onclick=async()=>{const b=$('#v7PinSave');b.disabled=true;try{const data=await api('/v7/pin/'+id,v6JSON('PUT',{slot:$('#v7PinSlot').value?Number($('#v7PinSlot').value):null}));v.pin_slot=data.pin_slot;$('#v7PinStatus').textContent='Posição salva.';refresh();}catch(e){$('#v7PinStatus').textContent=e.message}finally{b.disabled=false}};
}
let v7StudioFilter='all',v7StudioSort='recent',v52StudioQuery='';
function v52NormalizeText(value){return String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();}
function v52StudioCounts(own){const counts={all:own.length,published:0,scheduled:0,hidden:0,other:0};for(const v of own){const k=v.moderation_status;counts[['published','scheduled','hidden'].includes(k)?k:'other']++;}return counts;}
function v52StudioOverview(own,list){const c=v52StudioCounts(own);return '<section class="v52-studio-summary" aria-label="Estado das publicações">'+[['all','Todos'],['published','Publicados'],['scheduled','Agendados'],['hidden','Ocultos']].map(([k,label])=>'<button class="v52-studio-kpi '+(v7StudioFilter===k?'active':'')+'" aria-pressed="'+(v7StudioFilter===k)+'" data-v52-studio-state="'+k+'"><b>'+c[k].toLocaleString('pt-BR')+'</b><span>'+label+'</span></button>').join('')+'</section><form id="v52StudioSearch" class="v52-studio-search"><label>Buscar minhas publicações<input id="v52StudioQuery" maxlength="100" type="search" value="'+esc(v52StudioQuery)+'" placeholder="Título, categoria ou descrição"></label><button class="ghost" type="submit">Buscar</button><span class="notice" role="status">'+list.length+' de '+own.length+' publicações</span></form>';}
document.addEventListener('submit',e=>{if(e.target.id!=='v52StudioSearch')return;e.preventDefault();v52StudioQuery=$('#v52StudioQuery').value.trim().slice(0,100);render();});
document.addEventListener('click',e=>{const b=e.target.closest('[data-v52-studio-state]');if(!b)return;v7StudioFilter=b.dataset.v52StudioState;render();});
function v7StudioControls(own){
 return '<div class="v7-studio-controls"><label>Estado<select id="v7StudioFilter">'+[['all','Todos'],['published','Publicados'],['scheduled','Agendados'],['hidden','Ocultos']].map(([id,label])=>'<option value="'+id+'" '+(v7StudioFilter===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Ordenar por<select id="v7StudioSort">'+[['recent','Mais recentes'],['views','Mais vistos'],['likes','Mais curtidos']].map(([id,label])=>'<option value="'+id+'" '+(v7StudioSort===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label><span class="notice">'+own.length+' vídeos</span></div>';
}
function v7StudioList(own){const q=v52NormalizeText(v52StudioQuery);const list=own.filter(v=>(v7StudioFilter==='all'||v.moderation_status===v7StudioFilter)&&(!q||v52NormalizeText([v.title,v.description,v.category].join(' ')).includes(q)));if(v7StudioSort==='views')list.sort((a,b)=>b.views-a.views);if(v7StudioSort==='likes')list.sort((a,b)=>b.likes-a.likes);return list;}
function v7Topics(){const selected=profile?.interests||[];return '<section class="v7-topic-box"><div><h2>Seus interesses</h2><p class="notice">Explore assuntos que você escolheu, sem usar seu histórico.</p></div>'+(selected.length?'<div class="v7-topic-chips">'+selected.map(c=>'<button class="chip" data-v7-topic="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>':'<p class="notice">Escolha seus interesses para encontrar novos vídeos.</p>')+'<button class="ghost" data-profile>Editar interesses</button></section>';}
async function showHistoryV7(){
 const slot=$('#content');slot.innerHTML=header('Histórico de reprodução','Vídeos que você assistiu com a personalização ativada.')+'<p class="notice">Carregando…</p>';
 try{const d=await api('/v7/history');if(page!=='history')return;
 if(!d.enabled){slot.innerHTML=header('Histórico de reprodução','O histórico só é registrado quando você ativa a personalização.')+'<div class="empty"><h3>Histórico desativado</h3><button class="primary" data-profile>Preferências de privacidade</button></div>';return;}
 addV6Videos(d.items.map(x=>x.video));slot.innerHTML=header('Histórico de reprodução','Últimos vídeos registrados; o progresso indica a maior proporção assistida.')+'<div class="row"><button class="ghost" data-v7-clear-history>Limpar histórico</button></div>'+(d.items.length?'<div class="shorts first-phase v7-history">'+d.items.map(x=>'<div>'+shortTile(x.video)+'<div class="v7-progress"><progress max="100" value="'+x.completion+'"></progress><small>'+x.completion+'% assistido</small></div></div>').join('')+'</div>':empty('Ainda não há histórico','Assista a um vídeo para aparecer aqui.'));loadVisiblePreviews();
 }catch(e){if(page==='history')slot.innerHTML=header('Histórico','')+'<p class="notice">'+esc(e.message)+'</p>';}
}
document.addEventListener('change',e=>{if(e.target.id==='v7StudioFilter'){v7StudioFilter=e.target.value;render()}if(e.target.id==='v7StudioSort'){v7StudioSort=e.target.value;render()}});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-v7-avatar],[data-v7-edit],[data-v7-topic],[data-v7-clear-history],[data-v7-comment-pin]');if(!b)return;e.preventDefault();
 if(b.hasAttribute('data-v7-avatar')){showAvatarV7();return;}
 if(b.dataset.v7Edit){editVideoV7(b.dataset.v7Edit);return;}
 if(b.dataset.v7Topic){if(page!=='explore')go('explore');category=b.dataset.v7Topic;render();return;}
 if(b.hasAttribute('data-v7-clear-history')){if(!confirm('Limpar histórico de reprodução e indicações de desinteresse?'))return;try{await api('/history',{method:'DELETE'});toast('Histórico limpo.');showHistoryV7();}catch(e){toast(e.message)}return;}
 if(b.dataset.v7CommentPin&&cinema){const s=cinema,v=s.pool[s.index];b.disabled=true;try{await api('/v7/comment-pin/'+v.id,v6JSON('PUT',{comment_id:b.dataset.v7CommentPin==='remove'?null:b.dataset.v7CommentPin}));if(cinema===s&&s.pool[s.index]?.id===v.id)cinemaLoadComments(s,v);}catch(e){toast(e.message)}finally{b.disabled=false}}
});

// Render comment mentions as escaped text and ordinary profile navigation.
function v19CommentMarkup(body){
 const source=String(body??'');let out='',at=0;
 for(const m of source.matchAll(/(?<![\p{L}\p{N}_.@])@([a-z0-9_.]{3,24})(?![a-z0-9_.])/giu)){
  out+=esc(source.slice(at,m.index))+'<button class="link v19-mention" data-creator="'+esc(m[1].toLowerCase())+'">'+esc(m[0])+'</button>';at=m.index+m[0].length;
 }
 return out+esc(source.slice(at));
}
async function v19CommentManager(videoId){
 const v=myVideos.find(x=>x.id===videoId);if(!v)return;
 let d=$('#v19CommentsDialog');if(!d){d=document.createElement('dialog');d.id='v19CommentsDialog';document.body.append(d);}
 d.innerHTML='<div class="dtop"><div><h2>Comentários ocultos</h2><p class="notice">'+esc(v.title)+'</p></div><button data-close="v19CommentsDialog" aria-label="Fechar">'+icon('x')+'</button></div><p class="notice">Você pode restaurar comentários que ocultou. Comentários ocultados pela moderação da plataforma não podem ser restaurados aqui. Até 50 itens recentes.</p><div id="v19HiddenList" role="status">Carregando…</div>';
 if(!d.open)d.showModal();
 const list=$('#v19HiddenList');
 try{const data=await api('/v19/comments/'+encodeURIComponent(videoId));if(!list.isConnected||!d.open)return;
 list.innerHTML=data.items.length?data.items.map(c=>'<div class="comment"><strong>'+esc(c.display_name||c.handle)+'</strong><p>'+esc(c.body)+'</p><button class="ghost" data-v19-restore="'+esc(c.id)+'" data-v19-video="'+esc(videoId)+'">Restaurar comentário</button></div>').join(''):'<p class="notice">Nenhum comentário ocultado por você.</p>';
 }catch(e){if(list.isConnected)list.textContent=e.message;}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-v19-hide],[data-v19-restore],[data-v19-comment-manager]');if(!b)return;e.preventDefault();
 if(b.dataset.v19CommentManager){await v19CommentManager(b.dataset.v19CommentManager);return;}
 const hidden=Boolean(b.dataset.v19Hide),id=b.dataset.v19Hide||b.dataset.v19Restore,videoId=b.dataset.v19Video;b.disabled=true;
 try{await api('/v19/comments/'+encodeURIComponent(videoId)+'/'+encodeURIComponent(id),v6JSON('PUT',{hidden}));
  toast(hidden?'Comentário ocultado. Você pode restaurar no Estúdio.':'Comentário restaurado.');
  if(hidden&&typeof cinema!=='undefined'&&cinema?.pool[cinema.index]?.id===videoId){cinema.replyTo=null;$('#replyContext')?.classList.add('hidden');await cinemaLoadComments(cinema,cinema.pool[cinema.index]);}
  if(!hidden)await v19CommentManager(videoId);
 }catch(err){toast(err.message)}finally{b.disabled=false;}
});

// V29: a local, manual promotion kit for the creator's visible profile and own published shorts.
function v29ShareOptions(own,account,viewerId,origin){
 if(account?.status!=='active'||!viewerId||!/^[a-z0-9_.]{3,24}$/.test(account.handle||''))return [];
 const root=new URL('/',origin),profileUrl=new URL(root);profileUrl.searchParams.set('creator',account.handle);
 const name=String(account.display_name||account.handle).slice(0,100),head={id:'profile',label:'Meu perfil',url:profileUrl.href,text:'Conheça meu perfil no YourClips: '+name+' (@'+account.handle+').'};
 const items=(Array.isArray(own)?own:[]).filter(v=>v.owner===viewerId&&v.format==='short'&&v.moderation_status==='published'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v.id));
 return [head,...items.slice(0,200).map(v=>{const url=new URL(root);url.searchParams.set('v',v.id);return {id:v.id,label:String(v.title||'Vídeo curto'),url:url.href,text:'Assista ao meu vídeo no YourClips: '+String(v.title||'Vídeo curto')+'.'};})];
}
function v29SharePanel(){
 const options=v29ShareOptions(myVideos,profile,me?.id,location.origin);if(!options.length)return '';
 return '<section class="v29-share" id="v29Share"><div><h2>Divulgue seu conteúdo</h2><p>Crie um convite com link direto para seu perfil ou um vídeo publicado. Compartilhe apenas onde for bem-vindo.</p></div><div class="v29-share-grid"><label class="field">O que divulgar?<select id="v29Target">'+options.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join('')+'</select></label><label class="field">Mensagem para compartilhar<textarea id="v29Message" rows="3" maxlength="800"></textarea></label></div><div class="row"><button class="primary" id="v29Copy">Copiar mensagem e link</button><button class="ghost" id="v29Link">Copiar só o link</button>'+(navigator.share?'<button class="ghost" id="v29Native">Compartilhar</button>':'')+'</div><p class="notice" id="v29Status" role="status"></p></section>';
}
function mountV29Share(){
 const el=$('#v29Share');if(!el)return;
 const options=v29ShareOptions(myVideos,profile,me?.id,location.origin),select=$('#v29Target'),input=$('#v29Message'),status=$('#v29Status'),current=()=>options.find(x=>x.id===select.value);
 const update=()=>{const x=current();input.value=x?.text||'';status.textContent='';};select.onchange=update;update();
 async function copy(linkOnly){const x=current();if(!x)return;const text=linkOnly?x.url:(input.value.trim()?input.value.trim()+'\n':'')+x.url;try{await navigator.clipboard.writeText(text);status.textContent=linkOnly?'Link copiado.':'Mensagem e link copiados.';}catch{prompt('Copie para compartilhar:',text);}}
 $('#v29Copy').onclick=()=>copy(false);$('#v29Link').onclick=()=>copy(true);
 const native=$('#v29Native');if(native)native.onclick=async()=>{const x=current();if(!x)return;try{await navigator.share({title:x.label,text:input.value.trim(),url:x.url});}catch(e){if(e.name!=='AbortError')await copy(false);}};
}

async function loadV31Samples(){
 const el=$('#v31Samples');if(!el)return;
 if(profile?.status!=='active'){el.hidden=true;return;}
 const options=myVideos.filter(v=>v.owner===me?.id&&v.format==='short'&&v.moderation_status==='published');
 el.innerHTML='<h2>Amostras públicas</h2><p class="notice">Carregando…</p>';
 try{const d=await api('/v31/samples');if(!el.isConnected||page!=='studio')return;const active=new Set(d.items.map(x=>x.video_id));
 el.innerHTML='<h2>Amostras públicas</h2><p>Autorize os primeiros 8 segundos sem áudio de um vídeo, com título e @perfil visíveis sem login. O vídeo completo continua protegido. A amostra pode ser copiada por terceiros; retire o acesso quando quiser. Limite: '+d.limit+' por criador.</p>'+(options.length?'<div class="v31-list">'+options.map(v=>'<div class="v31-row"><div><strong>'+esc(v.title)+'</strong><small>'+(active.has(v.id)?'Amostra pública ativa':'Somente usuários autenticados')+'</small></div><button class="ghost" data-v31-id="'+esc(v.id)+'" data-v31-action="'+(active.has(v.id)?'delete':'enable')+'">'+(active.has(v.id)?'Retirar amostra':'Gerar amostra pública')+'</button></div>').join('')+'</div>':'<p class="notice">Publique um vídeo curto para habilitar esta opção.</p>')+'<p id="v31Status" role="status" class="notice"></p>';
 el.onclick=async e=>{const b=e.target.closest('[data-v31-action]');if(!b||el.dataset.busy)return;const id=b.dataset.v31Id,remove=b.dataset.v31Action==='delete';if(!remove&&!confirm('Autoriza que os primeiros 8 segundos sem áudio, o título e o @perfil deste vídeo sejam acessíveis sem login? Não publique material privado ou sem autorização.'))return;
 el.dataset.busy='1';b.disabled=true;$('#v31Status').textContent=remove?'Retirando amostra…':'Preparando amostra. Aguarde até um minuto…';
 try{await api('/v31/samples/'+encodeURIComponent(id),remove?{method:'DELETE'}:{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({consent:true})});toast(remove?'Amostra retirada.':'Amostra criada. Compartilhe o link do vídeo.');if(el.isConnected)await loadV31Samples();}catch(err){if(el.isConnected)$('#v31Status').textContent=err.message;}finally{delete el.dataset.busy;b.disabled=false;}};
 }catch(e){if(el.isConnected)el.innerHTML='<h2>Amostras públicas</h2><p class="notice">'+esc(e.message)+'</p>';}
}
async function loadV32Referrals(){
 const el=$('#v32Referrals');if(!el)return;if(profile?.status!=='active'){el.hidden=true;return;}
 el.innerHTML='<h2>Meu convite</h2><p class="notice">Consultando…</p>';
 try{const d=await api('/v32/referrals');if(!el.isConnected||page!=='studio')return;const url=d.code?location.origin+'/?ref='+encodeURIComponent(d.code):'';
 el.innerHTML='<h2>Meu convite</h2><p>Convide novos usuários. A contagem só considera contas novas que confirmaram o e-mail e entraram. Não gera recompensas, e os dados dos convidados não são exibidos.</p><div class="v32-stats"><div><b>'+formatMetric(d.verified)+'</b><small>Contas verificadas</small></div><div><b>'+formatMetric(d.active_profiles)+'</b><small>Com perfil ativo</small></div></div>'+(url?'<label class="field">Seu link<input id="v32Link" readonly value="'+esc(url)+'"></label><button class="primary" id="v32Copy">Copiar convite</button>':'<button class="primary" id="v32Create">Gerar meu link</button>')+'<p class="notice" id="v32Status" role="status"></p>';
 if(url)$('#v32Copy').onclick=async()=>{const message='Conheça o YourClips! Crie sua conta grátis por meu convite: '+url;try{await navigator.clipboard.writeText(message);$('#v32Status').textContent='Convite copiado.'}catch{prompt('Copie seu convite:',message)}};
 else $('#v32Create').onclick=async e=>{e.currentTarget.disabled=true;try{await api('/v32/referrals',{method:'POST'});if(el.isConnected)await loadV32Referrals();}catch(err){if(el.isConnected)$('#v32Status').textContent=err.message;}finally{if($('#v32Create'))$('#v32Create').disabled=false}};
 }catch(e){if(el.isConnected)el.innerHTML='<h2>Meu convite</h2><p class="notice">'+esc(e.message)+'</p>';}
}

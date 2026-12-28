const v8SpeedOptions=[.75,1,1.25,1.5,2];
function v8Speed(value){const n=Number(value);return v8SpeedOptions.includes(n)?n:1;}
function v8Duration(n){return Number.isFinite(Number(n))&&Number(n)>0?clock(Number(n)):'';}
function v8CoverMarkup(v){
 if(v.cover_version)return '<img class="v8-static-cover" src="/api/v8/cover/'+esc(v.id)+'?v='+encodeURIComponent(v.cover_version)+'" alt="" loading="lazy" decoding="async">';
 return '<video preload="none" muted playsinline data-preview-src="/api/videos/'+esc(v.id)+'/media#t='+Number(v.cover_seconds??.1)+'" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2"></video>';
}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.classList.contains('v8-static-cover'))e.target.remove()},true);
function v8ImageFrom(source){
 const width=source.videoWidth||source.naturalWidth,height=source.videoHeight||source.naturalHeight;
 if(!width||!height||width*height>40000000)throw Error('Imagem indisponível ou muito grande.');
 const c=document.createElement('canvas');c.width=270;c.height=480;const ctx=c.getContext('2d');ctx.fillStyle='#101719';ctx.fillRect(0,0,270,480);
 const scale=Math.max(270/width,480/height),w=width*scale,h=height*scale;
 ctx.drawImage(source,(270-w)/2,(480-h)/2,w,h);
 let result='';for(const quality of [.74,.60,.48,.35,.24]){result=c.toDataURL('image/jpeg',quality);if(result.length<=48023)break;}
 const jpeg=result.split(',')[1];if(!jpeg||jpeg.length>48000)throw Error('Não foi possível reduzir a capa.');
 return {jpeg,canvas:c};
}
function v8CaptureFile(file,seconds,signal){
 return new Promise(resolve=>{
  const v=document.createElement('video'),url=URL.createObjectURL(file);let done=false,timer,target=0;
  const finish=(cover=null)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);resolve(cover);};
  const abort=()=>finish();
  const frame=()=>{if(done||v.seeking||v.readyState<2||Math.abs(v.currentTime-target)>.25)return;try{finish(v8ImageFrom(v).jpeg)}catch{finish()}};
  v.muted=true;v.playsInline=true;v.preload='auto';
  v.addEventListener('loadedmetadata',()=>{if(done)return;target=Math.min(Math.max(0,Number(seconds)||0),Math.max(0,(v.duration||0)-.08));try{v.currentTime=target;frame()}catch{finish()}});
  v.addEventListener('seeked',frame);v.addEventListener('loadeddata',frame);v.addEventListener('error',()=>finish());timer=setTimeout(()=>finish(),6500);
  if(signal?.aborted){finish();return;}signal?.addEventListener('abort',abort,{once:true});v.src=url;
 });
}
async function v8SaveAutoCover(id,jpeg){
 if(!jpeg||!uuidV6Client(id))return;
 try{const r=await api('/v8/cover/'+id,v6JSON('PUT',{jpeg}));for(const v of [...videos,...myVideos,...savedVideos])if(v.id===id)v.cover_version=r.cover_version;}catch{toast('Vídeo salvo. A capa automática não pôde ser criada; você pode defini-la no Estúdio.')}
}
const uuidV6Client=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
function openCoverV8(id){
 const v=myVideos.find(x=>x.id===id);if(!v)return;
 let d=$('#v8CoverDialog');if(!d){d=document.createElement('dialog');d.id='v8CoverDialog';document.body.append(d);}
 d.innerHTML='<div class="dtop"><h2>Capa do vídeo</h2><button data-close="v8CoverDialog" aria-label="Fechar">'+icon('x')+'</button></div><section class="v7-dialog"><p>'+esc(v.title)+'</p><div class="v8-cover-preview">'+(v.cover_version&&v.moderation_status==='published'?'<img src="/api/v8/cover/'+esc(v.id)+'?v='+encodeURIComponent(v.cover_version)+'" alt="Capa atual">':'<span>Prévia da capa</span>')+'</div><label class="field">Escolher imagem<input id="v8CoverFile" type="file" accept="image/jpeg,image/png,image/webp"></label><p class="notice">Use sua própria imagem. O recorte é vertical e os metadados são removidos.</p><div class="row"><button class="primary" id="v8CoverSave" disabled>Salvar capa</button><button id="v8CoverRemove" class="ghost danger" '+(!v.cover_version?'disabled':'')+'>Remover capa</button></div><p class="notice" id="v8CoverStatus" role="status"></p></section>';
 let jpeg=null,seq=0;d.showModal();
 $('#v8CoverFile').onchange=async e=>{const n=++seq,f=e.target.files[0],b=$('#v8CoverSave');b.disabled=true;jpeg=null;if(!f)return;if(f.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type)){$('#v8CoverStatus').textContent='Escolha uma imagem JPEG, PNG ou WebP de até 10 MB.';return;}const url=URL.createObjectURL(f);
 try{const img=new Image();img.src=url;await img.decode();if(n!==seq||!d.open)return;const result=v8ImageFrom(img);jpeg=result.jpeg;d.querySelector('.v8-cover-preview').replaceChildren(result.canvas);b.disabled=false;$('#v8CoverStatus').textContent='Confira a prévia.';}catch(err){if(n===seq&&d.open)$('#v8CoverStatus').textContent=err.message;}finally{URL.revokeObjectURL(url)}};
 const save=async remove=>{if(remove&&!confirm('Remover a capa personalizada? O vídeo será mantido.'))return;if(!remove&&!jpeg)return;const b=$('#v8CoverSave'),r=$('#v8CoverRemove');b.disabled=r.disabled=true;try{await api('/v8/cover/'+id,remove?{method:'DELETE'}:v6JSON('PUT',{jpeg}));d.close();toast(remove?'Capa removida.':'Capa atualizada.');refresh();}catch(e){$('#v8CoverStatus').textContent=e.message}finally{b.disabled=!jpeg;r.disabled=!v.cover_version}};
 $('#v8CoverSave').onclick=()=>save(false);$('#v8CoverRemove').onclick=()=>save(true);
}
let v8CollectionSeq=0;
async function mountV8Collections(){
 const slot=$('#v8Collections');if(!slot)return;const seq=++v8CollectionSeq;
 try{const d=await api('/v8/collections');if(seq!==v8CollectionSeq||!slot.isConnected||page!=='saved')return;
 const choices=savedVideos.map(v=>'<option value="'+esc(v.id)+'">'+esc(v.title)+'</option>').join('');
 slot.innerHTML='<div class="sechead"><div><h2>Minhas pastas</h2><p class="notice">Privadas, visíveis apenas para você.</p></div><button class="ghost" data-v8-folder-new>Criar pasta</button></div>'+(d.collections.length?d.collections.map(c=>'<details class="v8-folder"><summary>'+esc(c.title)+' · '+c.videos.length+' vídeos</summary><div class="row v8-folder-tools"><select aria-label="Vídeo salvo" data-v8-folder-select="'+esc(c.id)+'"><option value="">Selecione um vídeo salvo</option>'+choices+'</select><button class="ghost" data-v8-folder-add="'+esc(c.id)+'">Adicionar</button><button class="link" data-v8-folder-rename="'+esc(c.id)+'">Renomear</button><button class="link danger" data-v8-folder-delete="'+esc(c.id)+'">Excluir pasta</button></div>'+(c.videos.length?'<div class="shorts first-phase">'+c.videos.map(v=>'<div>'+shortTile(v)+'<button class="link" data-v8-folder-remove="'+esc(c.id)+'" data-v8-folder-video="'+esc(v.id)+'">Retirar da pasta</button></div>').join('')+'</div>':'<p class="notice">Adicione vídeos que você salvou.</p>')+'</details>').join(''):'<p class="notice">Crie uma pasta para organizar seus vídeos salvos por assunto.</p>');
 for(const c of d.collections)addV6Videos(c.videos);
 if(!slot.dataset.v8Ready){slot.dataset.v8Ready='1';slot.addEventListener('toggle',()=>loadVisiblePreviews(),true);}
 slot.onclick=async e=>{const b=e.target.closest('[data-v8-folder-new],[data-v8-folder-add],[data-v8-folder-delete],[data-v8-folder-rename],[data-v8-folder-remove]');if(!b)return;b.disabled=true;try{
  if(b.hasAttribute('data-v8-folder-new')){const title=prompt('Nome da pasta (até 60 caracteres):');if(!title?.trim())return;await api('/v8/collections',v6JSON('POST',{title}));}
  else if(b.dataset.v8FolderAdd){const id=b.dataset.v8FolderAdd,choice=slot.querySelector('[data-v8-folder-select="'+id+'"]').value;if(!choice){toast('Selecione um vídeo salvo.');return;}await api('/v8/collections/'+id+'/'+choice,v6JSON('PUT',{}));}
  else if(b.dataset.v8FolderRename){const current=d.collections.find(c=>c.id===b.dataset.v8FolderRename);const title=prompt('Novo nome:',current?.title||'');if(!title?.trim())return;await api('/v8/collections/'+b.dataset.v8FolderRename,v6JSON('PUT',{title}));}
  else if(b.dataset.v8FolderDelete){if(!confirm('Excluir apenas esta pasta? Os vídeos continuarão salvos.'))return;await api('/v8/collections/'+b.dataset.v8FolderDelete,{method:'DELETE'});}
  else await api('/v8/collections/'+b.dataset.v8FolderRemove+'/'+b.dataset.v8FolderVideo,{method:'DELETE'});
  toast('Pasta atualizada.');mountV8Collections();
 }catch(err){toast(err.message)}finally{b.disabled=false}};
 loadVisiblePreviews();
 }catch(e){if(slot.isConnected)slot.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v8-folder-retry>Atualizar pastas</button>';}
}
async function v8DraftAction(action,b){
 if(editorBusy){toast('Aguarde o envio ou exportação.');return;}b.disabled=true;const status=$('#v8DraftStatus');try{
  if(action==='save'){await api('/v8/draft',v6JSON('PUT',{title:$('#title').value,description:$('#description').value,category:$('#category').value}));status.textContent='Rascunho salvo. O arquivo de vídeo não foi enviado.';}
  if(action==='load'){const r=await api('/v8/draft');if(!r.draft){status.textContent='Nenhum rascunho salvo.';return;}if(($('#title').value||$('#description').value)&&!confirm('Substituir título e descrição atuais pelo rascunho?'))return;$('#title').value=r.draft.title;$('#description').value=r.draft.description;$('#category').value=r.draft.category;status.textContent='Rascunho carregado. Selecione o vídeo para publicar.';}
  if(action==='delete'&&confirm('Excluir o rascunho de texto salvo?')){await api('/v8/draft',{method:'DELETE'});status.textContent='Rascunho removido.';}
 }catch(e){status.textContent=e.message}finally{b.disabled=false;}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-v8-cover],[data-v8-draft],[data-v8-folder-retry]');if(!b)return;e.preventDefault();if(b.dataset.v8Cover)openCoverV8(b.dataset.v8Cover);else if(b.dataset.v8Draft)v8DraftAction(b.dataset.v8Draft,b);else mountV8Collections();});

let v6Reply=null;
const v6JSON=(method,data)=>({method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
function addV6Videos(rows){for(const v of rows)if(!videos.some(x=>x.id===v.id))videos.push(v);}
async function mountCollections(handle,own,seq,body){
 const slot=document.createElement('section');slot.className='v6-collections';slot.innerHTML='<h2>Playlists e republicações</h2><p class="notice">Carregando…</p>';body.append(slot);
 const reload=()=>openCreator(handle);
 try{const data=await api('/v6/collections/'+encodeURIComponent(handle));if(seq!==creatorSeq||!slot.isConnected)return;
 for(const pl of data.playlists)addV6Videos(pl.videos);addV6Videos(data.reposts);
 const choices=myVideos.filter(v=>v.moderation_status==='published').map(v=>'<option value="'+esc(v.id)+'">'+esc(v.title)+'</option>').join('');
 slot.innerHTML='<div class="sechead"><h2>Playlists</h2>'+(own?'<button class="ghost" id="v6NewPlaylist">Criar playlist</button>':'')+'</div>'+(data.playlists.length?data.playlists.map(p=>'<details class="v6-playlist"><summary>'+esc(p.title)+' · '+p.videos.length+' vídeos</summary>'+(own?'<div class="row"><select aria-label="Vídeo para adicionar" data-pl-select="'+esc(p.id)+'"><option value="">Escolha um vídeo</option>'+choices+'</select><button class="ghost" data-pl-add="'+esc(p.id)+'">Adicionar</button><button class="ghost danger" data-pl-delete="'+esc(p.id)+'">Excluir playlist</button></div>':'')+(p.videos.length?'<div class="shorts first-phase">'+p.videos.map(v=>'<div>'+shortTile(v)+(own?'<button class="link" data-pl-remove="'+esc(p.id)+'" data-pl-video="'+esc(v.id)+'">Retirar da playlist</button>':'')+'</div>').join('')+'</div>':'<p class="notice">Nenhum vídeo nesta playlist.</p>')+'</details>').join(''):'<p class="notice">Nenhuma playlist.</p>')+'<div class="sechead"><h2>Republicações</h2></div>'+(data.reposts.length?'<div class="shorts first-phase">'+data.reposts.map(shortTile).join('')+'</div>':'<p class="notice">Nenhum vídeo republicado.</p>');
 slot.addEventListener('toggle',()=>loadVisiblePreviews(),true);
 slot.onclick=async e=>{const b=e.target.closest('#v6NewPlaylist,[data-pl-add],[data-pl-delete],[data-pl-remove]');if(!b)return;b.disabled=true;try{
  if(b.id==='v6NewPlaylist'){const title=prompt('Nome da playlist (até 60 caracteres):');if(!title?.trim())return;await api('/v6/playlists',v6JSON('POST',{title}));}
  else if(b.dataset.plAdd){const id=b.dataset.plAdd,choice=slot.querySelector('[data-pl-select="'+id+'"]').value;if(!choice){toast('Escolha um vídeo.');return;}await api('/v6/playlists/'+id+'/'+choice,v6JSON('PUT',{}));}
  else if(b.dataset.plDelete){if(!confirm('Excluir apenas a playlist, mantendo os vídeos?'))return;await api('/v6/playlists/'+b.dataset.plDelete,{method:'DELETE'});}
  else await api('/v6/playlists/'+b.dataset.plRemove+'/'+b.dataset.plVideo,{method:'DELETE'});
  toast('Playlist atualizada.');reload();
 }catch(err){toast(err.message)}finally{b.disabled=false}};
 loadVisiblePreviews();
 }catch(e){if(slot.isConnected)slot.textContent=e.message}
}
async function mountFollowingReposts(){
 const slot=document.createElement('section');slot.className='section v6-collections';slot.innerHTML='<div class="sechead"><h2>Republicados por quem você segue</h2></div><p class="notice">Carregando…</p>';$('#content').append(slot);
 try{const data=await api('/v6/following-reposts');if(page!=='following'||!slot.isConnected)return;addV6Videos(data.videos);slot.innerHTML='<div class="sechead"><h2>Republicados por quem você segue</h2></div>'+(data.videos.length?'<div class="shorts first-phase">'+data.videos.map(shortTile).join('')+'</div>':'<p class="notice">Nenhuma republicação por enquanto.</p>');loadVisiblePreviews();}catch(e){if(slot.isConnected)slot.textContent=e.message}
}
function wireV6Cinema(s,v,alive){
 const extra=$('#cinemaExtra');
 if(v.owner!==me?.id){const b=document.createElement('button');b.className='cinema-dismiss';b.textContent=v.reposted?'Desfazer republicação':'Republicar';b.setAttribute('aria-pressed',String(!!v.reposted));extra.prepend(b);b.onclick=async()=>{b.disabled=true;try{const d=await api('/v6/repost/'+v.id,v6JSON('PUT',{reposted:!v.reposted}));v.reposted=d.reposted;for(const x of [...videos,...savedVideos])if(x.id===v.id)x.reposted=d.reposted;if(alive()){b.textContent=d.reposted?'Desfazer republicação':'Republicar';b.setAttribute('aria-pressed',String(d.reposted));toast(d.reposted?'Republicado no seu perfil.':'Republicação removida.')}}catch(e){toast(e.message)}finally{b.disabled=false}};}
 if(v.has_captions){const b=document.createElement('button');b.className='cinema-dismiss';b.textContent='Legendas: desligadas';extra.prepend(b);b.onclick=()=>{const track=s.player?.textTracks?.[0];if(!track)return;track.mode=track.mode==='showing'?'hidden':'showing';b.textContent=track.mode==='showing'?'Legendas: ligadas':'Legendas: desligadas';};}
}
function openCaptionEditor(id){
 const v=myVideos.find(x=>x.id===id);if(!v)return;let d=$('#v6CaptionDialog');if(!d){d=document.createElement('dialog');d.id='v6CaptionDialog';document.body.append(d);}
 d.innerHTML='<div class="dtop"><h2>Legendas do vídeo</h2><button data-close="v6CaptionDialog" aria-label="Fechar">'+icon('x')+'</button></div><div class="v6-caption"><p>'+esc(v.title)+'</p><p class="notice">Importe um arquivo .vtt sincronizado com o vídeo final. A geração automática por IA ainda não está disponível.</p><label class="field">Arquivo WebVTT<input id="v6VttFile" type="file" accept=".vtt,text/vtt"></label><label class="field">Ou cole o WebVTT<textarea id="v6VttText" rows="7" maxlength="32000" placeholder="WEBVTT&#10;&#10;00:00.000 --> 00:03.000&#10;Sua legenda"></textarea></label><div class="row"><button class="primary" id="v6SaveVtt">Salvar legendas</button><button class="ghost danger" id="v6RemoveVtt">Retirar legendas</button></div><p role="status" id="v6VttStatus" class="notice"></p></div>';
 d.showModal();$('#v6VttFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>35000){$('#v6VttStatus').textContent='Arquivo acima do limite.';return;}$('#v6VttText').value=await f.text();};
 const save=async remove=>{const b=$('#v6SaveVtt'),r=$('#v6RemoveVtt');if(remove&&!confirm('Retirar as legendas deste vídeo?'))return;if(!remove&&!$('#v6VttText').value.trim()){toast('Importe ou cole as legendas.');return;}b.disabled=r.disabled=true;try{await api('/v6/captions/'+id,v6JSON('PUT',{vtt:remove?'':$('#v6VttText').value}));toast(remove?'Legendas retiradas.':'Legendas salvas.');d.close();refresh();}catch(e){$('#v6VttStatus').textContent=e.message}finally{b.disabled=r.disabled=false}};
 $('#v6SaveVtt').onclick=()=>save(false);$('#v6RemoveVtt').onclick=()=>save(true);
}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-v6-reply],[data-v6-caption],[data-v6-publish]');if(!b)return;e.preventDefault();if(b.dataset.v6Publish){if(!confirm('Publicar o vídeo agendado agora?'))return;b.disabled=true;try{await api('/v6/schedule/'+b.dataset.v6Publish,v6JSON('PUT',{publish_now:true}));toast('Vídeo publicado!');refresh()}catch(e){toast(e.message)}finally{b.disabled=false}return;}if(b.dataset.v6Caption){openCaptionEditor(b.dataset.v6Caption);return;}const id=b.dataset.v6Reply;$('#watchDialog').close();openUpload();if($('#uploadDialog').open){v6Reply=id;$('#videoReplyContext').textContent='Este vídeo ficará vinculado ao comentário como resposta.';$('#videoReplyContext').classList.remove('hidden');}});

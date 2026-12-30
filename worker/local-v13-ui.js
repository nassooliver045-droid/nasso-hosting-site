// Local, opt-in storage. Per-account keys; no source media is uploaded by draft saving.
let v13DBPromise=null,v13Pending=null,v13PendingLoading=false,v13PendingSeq=0,v13Checking=false;
const v13Owner=()=>me?.id?String(me.id):'';
function v13DB(){
 if(v13DBPromise)return v13DBPromise;
 v13DBPromise=new Promise((resolve,reject)=>{
  if(!window.indexedDB)return reject(Error('Armazenamento local indisponível.'));
  const r=indexedDB.open('vertice-local-v13',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('items'))r.result.createObjectStore('items',{keyPath:'key'});};
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();v13DBPromise=null;};resolve(r.result);};r.onerror=()=>reject(r.error||Error('Armazenamento indisponível.'));r.onblocked=()=>reject(Error('Feche outras abas do YourClips e tente novamente.'));
 }).catch(e=>{v13DBPromise=null;throw e;});return v13DBPromise;
}
async function v13Local(kind,action,value=null,owner=v13Owner(),expected=null){
 if(!owner||!['project','upload'].includes(kind))throw Error('Entre na sua conta.');
 const db=await v13DB(),key=owner+':'+kind;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('items',action==='get'?'readonly':'readwrite'),store=tx.objectStore('items');let result=null;
  tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Não foi possível acessar o armazenamento local.'));
  if(action==='get'){const r=store.get(key);r.onsuccess=()=>{if(r.result?.owner===owner&&r.result?.kind===kind&&r.result?.version===1)result=r.result;};}
  else if(action==='put'&&kind==='upload'){const r=store.get(key);r.onsuccess=()=>{if(r.result&&r.result.requestId!==value.requestId){tx.abort();return;}store.put({...value,key,kind,owner,version:1,savedAt:Date.now()});};}
  else if(action==='put')store.put({...value,key,kind,owner,version:1,savedAt:Date.now()});
  else if(expected){const r=store.get(key);r.onsuccess=()=>{if(r.result?.requestId===expected)store.delete(key);};}
  else store.delete(key);
 });
}
function v13StorageError(e){return e?.name==='QuotaExceededError'?'Espaço insuficiente no navegador. Exclua um projeto local ou libere espaço.':e?.message||'Não foi possível salvar neste navegador.';}
function v13ProjectMessage(text){tn('v13ProjectStatus').textContent=text;}
function v13ProjectSnapshot(p){
 const clip=c=>({file:c.file,name:c.name,duration:c.duration,from:c.from,to:c.to,volume:c.volume,framing:c.framing||'contain',mirror:c.mirror===true});
 return {clips:p.clips.map(clip),audio:p.audio?{file:p.audio.file,name:p.audio.name,duration:p.audio.duration,offset:p.audio.offset,volume:p.audio.volume}:null,cues:p.cues.map(c=>({text:c.text,from:c.from,to:c.to,position:c.position,style:c.style})),template:tn('v12Template').value,transition:tn('v12Transition').value,quality:tn('v12Quality').value};
}
function v13SavedProjectValid(record){
 const validBlob=(f,max)=>f instanceof Blob&&f.size>0&&f.size<=max;
 return record&&Array.isArray(record.clips)&&record.clips.length<=6&&record.clips.every(c=>validBlob(c.file,120*1024*1024)&&Number.isFinite(c.duration)&&c.duration>=.25)&&record.clips.reduce((n,c)=>n+c.file.size,0)<=240*1024*1024&&(!record.audio||validBlob(record.audio.file,30*1024*1024)&&Number.isFinite(record.audio.duration)&&record.audio.duration>=.25)&&Array.isArray(record.cues)&&record.cues.length<=8;
}
async function v13SaveProject(){
 const p=v12Project,owner=v13Owner();if(!p||p.loading||v12Session||!p.clips.length)return v13ProjectMessage('Adicione clipes antes de salvar.');
 const snap=v13ProjectSnapshot(p);if(!v13SavedProjectValid(snap))return v13ProjectMessage('Alguns arquivos não podem ser salvos. Reimporte os clipes.');
 tn('v13SaveProject').disabled=true;
 try{const prior=await v13Local('project','get',null,owner);if(v12Project!==p)return;if(prior&&!confirm('Substituir o projeto de montagem salvo neste dispositivo?'))return;await v13Local('project','put',snap,owner);if(v12Project===p)v13ProjectMessage('Montagem salva neste navegador. Não foi enviada ao servidor.');}
 catch(e){if(v12Project===p)v13ProjectMessage(v13StorageError(e));}finally{tn('v13SaveProject').disabled=false;}
}
async function v13RestoreProject(){
 const p=v12Project,owner=v13Owner();if(!p||p.loading||v12Session)return;
 tn('v13RestoreProject').disabled=true;
 try{
  const record=await v13Local('project','get',null,owner);if(v12Project!==p)return;
  if(!record)return v13ProjectMessage('Não há montagem salva para esta conta neste navegador.');
  if(!v13SavedProjectValid(record))return v13ProjectMessage('O projeto local é incompatível. Você pode excluí-lo e criar outro.');
  if((p.clips.length||p.audio)&&!confirm('Substituir a montagem aberta pela montagem salva?'))return;
  const prior=p.clips,priorAudio=p.audio,urls=[];
  const make=(c,kind)=>{const file=c.file,url=URL.createObjectURL(file);urls.push(url);const num=(n,d)=>Number.isFinite(n)?n:d;return {id:crypto.randomUUID(),file,url,name:String(c.name||file.name||kind).slice(0,160),duration:c.duration,size:file.size,from:num(c.from,0),to:num(c.to,Math.min(c.duration,178)),offset:num(c.offset,0),volume:num(c.volume,1),framing:['contain','cover','blur'].includes(c.framing)?c.framing:'contain',mirror:c.mirror===true};};
  try{const clips=record.clips.map(c=>make(c,'Clipe')),audio=record.audio?make(record.audio,'Áudio'):null;
   p.clips=clips;p.audio=audio;p.cues=record.cues.map(c=>({id:crypto.randomUUID(),text:String(c.text||'').slice(0,100),from:Number.isFinite(c.from)?c.from:0,to:Number.isFinite(c.to)?c.to:1,position:['top','center','bottom'].includes(c.position)?c.position:'bottom',style:['outline','yellow','boxed','light'].includes(c.style)?c.style:'outline'}));
   tn('v12Template').value=Object.hasOwn(V12_TEMPLATES,record.template)?record.template:'vertical';tn('v12Transition').value=['cut','black','white'].includes(record.transition)?record.transition:'cut';tn('v12Quality').value=['360','540','720'].includes(record.quality)?record.quality:'540';
   for(const c of prior)URL.revokeObjectURL(c.url);if(priorAudio)URL.revokeObjectURL(priorAudio.url);v12DrawList();v13ProjectMessage('Montagem restaurada. Revise os recortes antes de exportar.');
  }catch(e){for(const url of urls)URL.revokeObjectURL(url);throw e;}
 }catch(e){if(v12Project===p)v13ProjectMessage(v13StorageError(e));}finally{tn('v13RestoreProject').disabled=false;}
}
tn('v13SaveProject').onclick=v13SaveProject;tn('v13RestoreProject').onclick=v13RestoreProject;tn('v13RemoveProject').onclick=async()=>{if(!confirm('Excluir somente a montagem salva neste navegador? A montagem aberta não será alterada.'))return;try{await v13Local('project','delete');v13ProjectMessage('Projeto salvo excluído.');}catch(e){v13ProjectMessage(v13StorageError(e));}};
function v13ValidPending(r,owner=v13Owner()){
 return r&&r.owner===owner&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(r.requestId)&&r.file instanceof Blob&&r.file.size>0&&r.file.size<=40*1024*1024&&typeof r.params==='string'&&new URLSearchParams(r.params).get('request_id')===r.requestId&&Number(new URLSearchParams(r.params).get('size'))===r.file.size;
}
function v13PendingUI(message=''){
 const r=v13Pending,visible=!!r&&r.owner===v13Owner();tn('v13PendingPanel').classList.toggle('hidden',!visible);if(!visible)return;
 tn('v13PendingName').textContent=new URLSearchParams(r.params).get('title')||'Vídeo sem título';
 tn('v13PendingStatus').textContent=(r.storageError?'Arquivo não guardado: '+r.storageError+' ':'')+(message||(r.saved?'Arquivo guardado neste navegador.':'Arquivo disponível nesta sessão. Se fechar ou recarregar a página, poderá ser perdido.'));
 for(const id of ['v13RetryUpload','v13CheckUpload','v13DiscardUpload'])tn(id).disabled=!!activeUpload||v13Checking;
}
async function v13LoadPending(){
 const owner=v13Owner(),seq=++v13PendingSeq;if(!owner)return;
 if(v13ValidPending(v13Pending,owner)){v13PendingLoading=false;v13PendingUI();return;}
 v13Pending=null;v13PendingLoading=true;
 try{const r=await v13Local('upload','get',null,owner);if(seq!==v13PendingSeq||owner!==v13Owner())return;if(v13ValidPending(r,owner))v13Pending={...r,saved:true};}
 catch{}finally{if(seq===v13PendingSeq){v13PendingLoading=false;v13PendingUI();}}
}
async function v13ForgetPending(r){
 if(v13Pending?.requestId===r.requestId)v13Pending=null;
 try{await v13Local('upload','delete',null,r.owner,r.requestId);}catch{}v13PendingUI();
}
async function v13Complete(r,data){
 if(v13Pending?.requestId!==r.requestId)return;
 await v13ForgetPending(r);if(r.owner!==v13Owner())return;
 if(tn('uploadDialog').open){tn('uploadDialog').close();tn('uploadForm').reset();tn('fileLabel').textContent='Selecionar vídeo';tn('uploadStatus').textContent='';}
 toast(data.scheduled_at?'Vídeo agendado!':'Vídeo publicado!');go('studio');await v8SaveAutoCover(data.id,r.cover);refresh();
}
async function v13PrepareUpload(file,params,cover,session){
 const owner=v13Owner();if(!owner)throw Error('Entre na conta.');
 if(v13Pending)throw Error('Resolva o envio anterior antes de iniciar outro.');
 const requestId=crypto.randomUUID();params.set('request_id',requestId);
 const r={owner,requestId,file,params:params.toString(),cover,saved:false};v13Pending=r;
 if(tn('v13KeepUpload').checked){try{await v13Local('upload','put',r,owner);r.saved=true;}catch(e){r.storageError=v13StorageError(e);v13PendingUI('Não foi possível guardar o arquivo: '+r.storageError);}}
 if(session!==editor||!tn('uploadDialog').open||owner!==v13Owner())return;
 v13SendUpload(r);
}
function v52UploadProgress(loaded,total,elapsed){
 if(!Number.isFinite(total)||total<=0||!Number.isFinite(loaded))return {percent:0,label:'Enviando arquivo…'};
 const percent=Math.max(0,Math.min(100,Math.floor(loaded/total*100)));
 if(loaded>=total)return {percent:100,label:'Arquivo enviado. Validando e salvando…'};
 const remaining=loaded>0&&elapsed>=2000?Math.ceil((total-loaded)*elapsed/loaded/1000):null;
 return {percent,label:'Enviando '+percent+'%'+(remaining!==null&&remaining>0&&remaining<=3600?' · cerca de '+(remaining>=60?Math.ceil(remaining/60)+' min':remaining+' s')+' para concluir a transferência':'')};
}
function v13SendUpload(r){
 if(!v13ValidPending(r)||activeUpload||!tn('uploadDialog').open)return;
 if(navigator.onLine===false){v13PendingUI('Sem conexão. O envio continua pendente; verifique ou tente novamente quando a rede voltar.');return;}
 editorSetBusy(true);const xhr=new XMLHttpRequest();activeUpload=xhr;xhr.open('PUT','/api/upload?'+r.params);xhr.timeout=180000;xhr.setRequestHeader('Content-Type',r.file.type||'video/mp4');tn('publishBtn').textContent='Enviando…';tn('progress').classList.remove('hidden');tn('uploadStatus').textContent='Enviando arquivo…';v13PendingUI('Envio em andamento. A confirmação usa o mesmo identificador.');
 const started=Date.now();tn('progress').setAttribute('aria-valuenow','0');tn('progress').querySelector('div').style.width='0%';
 xhr.upload.onprogress=e=>{if(e.lengthComputable&&activeUpload===xhr){const p=v52UploadProgress(e.loaded,e.total,Date.now()-started);tn('progress').querySelector('div').style.width=p.percent+'%';tn('progress').setAttribute('aria-valuenow',String(p.percent));tn('uploadStatus').textContent=p.label;}};
 const reset=()=>{if(activeUpload!==xhr)return false;activeUpload=null;editorSetBusy(false);tn('publishBtn').textContent='Publicar vídeo';tn('progress').classList.add('hidden');return true;};
 const uncertain=()=>{if(!reset())return;tn('uploadStatus').textContent='Conexão interrompida ou tempo esgotado. Use Verificar envio ou Tentar novamente; não crie outro envio.';v13PendingUI('Ainda não confirmado. A retomada reenvia o arquivo inteiro com o mesmo identificador, se necessário.');};
 xhr.onload=async()=>{if(!reset())return;let data={};try{data=JSON.parse(xhr.responseText)}catch{}
  if([200,201].includes(xhr.status)&&typeof data.id==='string'){await v13Complete(r,data);return;}
  if(xhr.status===410){await v13ForgetPending(r);tn('uploadStatus').textContent=data.error||'O vídeo foi removido.';return;}
  tn('uploadStatus').textContent=data.error||'Não foi possível confirmar o envio.';v13PendingUI('Verifique a confirmação antes de reenviar.');};
 xhr.onerror=uncertain;xhr.ontimeout=uncertain;xhr.onabort=uncertain;xhr.send(r.file);
}
async function v13CheckPending(retry=false){
 const r=v13Pending;if(!v13ValidPending(r)||activeUpload||v13Checking||editorBusy)return;
 v13Checking=true;editorSetBusy(true);v13PendingUI('Consultando o servidor…');let resend=false;
 try{const data=await api('/v13/upload-status/'+r.requestId);if(v13Pending!==r||r.owner!==v13Owner())return;
  if(data.state==='complete'&&data.id){await v13Complete(r,data);return;}
  if(data.state==='removed'){await v13ForgetPending(r);toast('Esse envio já havia sido concluído e depois removido.');return;}
  if(data.state==='not_confirmed'){v13PendingUI('Ainda não há confirmação. Você pode reenviar o mesmo arquivo com segurança contra publicação duplicada.');resend=retry;}
 }catch(e){v13PendingUI(e.message+' Tente novamente quando a conexão voltar.');}finally{v13Checking=false;editorSetBusy(false);if(v13Pending===r){for(const id of ['v13RetryUpload','v13CheckUpload','v13DiscardUpload'])tn(id).disabled=false;}}
 if(resend&&v13Pending===r&&tn('uploadDialog').open)v13SendUpload(r);
}
tn('v13RetryUpload').onclick=()=>v13CheckPending(true);tn('v13CheckUpload').onclick=()=>v13CheckPending(false);
tn('v13DiscardUpload').onclick=async()=>{const r=v13Pending;if(!r||activeUpload||v13Checking)return;if(!confirm('Descartar o arquivo de recuperação? Isso não apaga um vídeo já publicado. Confira o Estúdio antes de começar outro envio.'))return;await v13ForgetPending(r);tn('uploadStatus').textContent='Recuperação descartada.';};
async function v13ClearDevice(){
 if(activeUpload||v13Checking||v12Active())return toast('Finalize o envio ou feche a montagem antes de limpar.');
 if(!confirm('Excluir o projeto e o arquivo de recuperação locais desta conta neste navegador? Não apaga vídeos publicados.'))return;
 try{await Promise.all([v13Local('project','delete'),v13Local('upload','delete')]);v13Pending=null;v13PendingUI();toast('Dados locais de edição e recuperação excluídos.');}catch(e){toast(v13StorageError(e));}
}

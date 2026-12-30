// Local-only camera; no capture permission is requested until an explicit start click.
let v11Camera=null,v11CapturedFile=null;
const v11CameraVideo=()=>editNode('v11CameraVideo');
function v11CameraActive(){return !!v11Camera;}
function v11CameraStatus(text){editNode('v11CameraStatus').textContent=text;}
function v11CameraButtons(mode){
 editNode('v11CameraStart').classList.toggle('hidden',mode!=='idle');
 editNode('v11CameraStop').classList.toggle('hidden',mode!=='recording');
 editNode('v11CameraUse').classList.toggle('hidden',mode!=='ready');
 editNode('v11CameraMic').disabled=mode!=='idle';editNode('v11CameraDuration').disabled=mode!=='idle';
}
function v11StopTracks(stream){stream?.getTracks().forEach(t=>t.stop());}
function v11CameraReset(){
 const state=v11Camera;v11Camera=null;
 if(state){clearInterval(state.clock);clearTimeout(state.timeout);v11StopTracks(state.stream);if(state.recorder?.state==='recording')try{state.recorder.stop()}catch{}if(state.url)URL.revokeObjectURL(state.url);}
 const video=v11CameraVideo();video.pause();video.srcObject=null;video.removeAttribute('src');video.controls=false;video.load();
 editNode('v11CameraCount').textContent='';v11CameraButtons('idle');editNode('v11CameraPanel').classList.add('hidden');
}
function v11RecordingType(){
 if(typeof MediaRecorder==='undefined')return '';
 return ['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type))||'';
}
editNode('v11CameraOpen').onclick=()=>{
 if(editorBusy)return;
 if(!editNode('v11CameraPanel').classList.contains('hidden')){v11CameraReset();return;}
 editNode('v11CameraPanel').classList.remove('hidden');v11CameraButtons('idle');
 v11CameraStatus(navigator.mediaDevices?.getUserMedia&&v11RecordingType()?'Escolha a duração. A câmera só será solicitada ao iniciar.':'Gravação WebM indisponível neste navegador. Selecione um arquivo de vídeo ou use Chrome/Edge compatível.');
};
editNode('v11CameraCancel').onclick=()=>v11CameraReset();
editNode('v11CameraStart').onclick=async()=>{
 if(editorBusy||v11Camera)return;
 const mime=v11RecordingType();
 if(!navigator.mediaDevices?.getUserMedia||!mime){v11CameraStatus('A gravação não está disponível neste navegador. Você ainda pode importar um vídeo.');return;}
 const duration=Number(editNode('v11CameraDuration').value);
 if(![15,30,60,120,170].includes(duration))return;
 const state={clock:null,timeout:null,stream:null,recorder:null,chunks:[],bytes:0,started:0,stopped:0,file:null,url:null};v11Camera=state;
 editor?.video.pause();v11CameraButtons('pending');v11CameraStatus('Aguardando permissão do navegador…');
 const alive=()=>v11Camera===state&&editNode('uploadDialog').open&&!document.hidden;
 const failure=message=>{if(v11Camera!==state)return;v11CameraReset();editNode('v11CameraPanel').classList.remove('hidden');v11CameraStatus(message);};
 try{
  state.stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:720},height:{ideal:1280},frameRate:{ideal:24,max:30},facingMode:{ideal:'user'}},audio:editNode('v11CameraMic').checked});
  if(!alive()){v11StopTracks(state.stream);if(v11Camera===state)v11CameraReset();return;}
  const preview=v11CameraVideo();preview.srcObject=state.stream;preview.muted=true;await preview.play();
  if(!alive()){v11StopTracks(state.stream);return;}
  for(const t of state.stream.getTracks())t.addEventListener('ended',()=>{if(alive()&&!state.stopped)failure('A câmera ou o microfone foi desconectado. Tente novamente.');},{once:true});
  state.recorder=new MediaRecorder(state.stream,{mimeType:mime,videoBitsPerSecond:exportBitrate(duration,true,'720'),audioBitsPerSecond:96000});
  const stop=()=>{
   if(!alive()||state.stopped||state.recorder.state!=='recording')return;state.stopped=performance.now();
   clearInterval(state.clock);clearTimeout(state.timeout);v11CameraButtons('pending');editNode('v11CameraCount').textContent='';v11CameraStatus('Preparando gravação local…');state.recorder.stop();v11StopTracks(state.stream);
  };state.stop=stop;
  state.recorder.ondataavailable=e=>{if(v11Camera!==state||!e.data.size)return;state.bytes+=e.data.size;if(state.bytes>40*1024*1024){failure('A gravação ultrapassou 40 MB. Tente uma duração menor.');return;}state.chunks.push(e.data);if(state.bytes>35*1024*1024)stop();};
  state.recorder.onerror=()=>failure('O navegador não conseguiu gravar o vídeo.');
  state.recorder.onstop=async()=>{
   v11StopTracks(state.stream);if(!alive())return;
   try{const elapsed=(state.stopped-state.started)/1000;if(elapsed<.25||elapsed>179.5||!state.chunks.length)throw Error('Grave um trecho válido de pelo menos 0,25 s.');
    const fixed=repairWebmDuration(await new Blob(state.chunks,{type:'video/webm'}).arrayBuffer(),elapsed);if(!alive())return;
    if(fixed.length>40*1024*1024)throw Error('A gravação ultrapassou o limite de 40 MB.');
    state.chunks=[];state.file=new File([fixed],'yourclips-gravacao.webm',{type:'video/webm'});state.url=URL.createObjectURL(state.file);
    preview.srcObject=null;preview.src=state.url;preview.controls=true;preview.load();v11CameraButtons('ready');v11CameraStatus('Gravação pronta. Confira a prévia e selecione Usar gravação para editar; nada foi enviado.');
   }catch(e){failure(e.message);}
  };
  const startRecording=()=>{if(!alive())return;try{
   clearInterval(state.clock);state.recorder.start(1000);state.started=performance.now();v11CameraButtons('recording');v11CameraStatus('Gravando no dispositivo. Use Parar quando terminar.');
   const tick=()=>{const remain=Math.max(0,duration-Math.floor((performance.now()-state.started)/1000));editNode('v11CameraCount').textContent='● '+remain+' s';if(remain<=0)stop();};
   tick();state.clock=setInterval(tick,250);state.timeout=setTimeout(stop,duration*1000);
  }catch(e){failure('Não foi possível iniciar a gravação.');}};
  let countdown=3;editNode('v11CameraCount').textContent=String(countdown);v11CameraStatus('Prepare-se para gravar…');
  state.clock=setInterval(()=>{if(!alive()){v11CameraReset();return;}countdown--;if(countdown<=0)startRecording();else editNode('v11CameraCount').textContent=String(countdown);},1000);
 }catch(e){if(v11Camera===state)failure(e.name==='NotAllowedError'?'Permissão negada. Autorize a câmera pelo navegador ou importe um arquivo.':e.name==='NotFoundError'?'Nenhuma câmera disponível. Importe um vídeo.':'Não foi possível abrir a câmera. Verifique se está disponível e tente novamente.');}
};
editNode('v11CameraStop').onclick=()=>v11Camera?.stop?.();
editNode('v11CameraUse').onclick=()=>{
 const file=v11Camera?.file;if(!file)return;
 v11CameraReset();v11CapturedFile=file;editNode('file').value='';editNode('file').required=false;
 editNode('fileLabel').textContent=file.name;editNode('uploadStatus').textContent='Gravação selecionada. Edite e publique quando quiser.';editorLoad(file);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&v11Camera){v11CameraReset();v11CameraStatus('Gravação encerrada ao sair da página.');}});
window.addEventListener('pagehide',()=>{if(v11Camera)v11CameraReset();});

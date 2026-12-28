let editor=null,editorBusy=false;
const editNode=id=>document.getElementById(id);
function editorReset(){
 if(editor){editor.controller.abort();cancelAnimationFrame(editor.frame);editor.video.pause();editor.video.removeAttribute('src');editor.video.load();URL.revokeObjectURL(editor.url);editor=null;}
 editNode('editorPanel').classList.add('hidden');
}
function editorDraw(s,plan){
 const c=editNode('editorCanvas'),ctx=c.getContext('2d');if(s.video.readyState<2)return;
 ctx.filter=EDIT_FILTERS[plan.filter];ctx.drawImage(s.video,0,0,c.width,c.height);ctx.filter='none';
 if(plan.text){const font=Math.max(16,Math.round(Math.min(c.width,c.height)*.065));ctx.font='700 '+font+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const lines=[];let line='';for(const word of plan.text.split(/\s+/)){const test=line?line+' '+word:word;if(line&&ctx.measureText(test).width>c.width*.86){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);const h=font*1.25,y=c.height*.80-(lines.length-1)*h/2;ctx.lineWidth=Math.max(2,font*.13);ctx.strokeStyle='rgba(0,0,0,.88)';ctx.fillStyle='#fff';lines.forEach((l,i)=>{ctx.strokeText(l,c.width/2,y+i*h,c.width*.9);ctx.fillText(l,c.width/2,y+i*h,c.width*.9)});}
}
function editorPlan(){if(!editor?.ready)throw Error('Aguarde o carregamento do vídeo.');const p=editPlan(editor.video.duration,editNode('editStart').value,editNode('editEnd').value,editNode('editCover').value,editNode('editFilter').value,editNode('editText').value);p.edited=p.render;p.quality=editNode('editQuality').value;p.compress=editNode('editCompress').checked||p.quality!=='auto';p.render=p.render||p.compress;return p;}
function editorState(){try{const p=editorPlan(),c=editNode('editorCanvas'),d=exportDimensions(editor.video.videoWidth,editor.video.videoHeight,p.quality);if(c.width!==d.width||c.height!==d.height){c.width=d.width;c.height=d.height;}editNode('editorStatus').textContent=(p.end-p.start).toFixed(1)+' s · '+(p.render?d.width+'×'+d.height+' · ':'')+(p.compress?'Otimização local ativada (a qualidade pode diminuir).':p.render?'Será exportado com as edições.':'Arquivo original preservado.');editorDraw(editor,p);}catch(e){editNode('editorStatus').textContent=e.message;}}
function editorSeek(video,time,signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(Error('Edição cancelada.'));if(Math.abs(video.currentTime-time)<.03&&video.readyState>=2)return resolve();const done=()=>{cleanup();resolve()},fail=()=>{cleanup();reject(Error('Não foi possível acessar o quadro escolhido.'))},cleanup=()=>{clearTimeout(timer);video.removeEventListener('seeked',done);video.removeEventListener('error',fail);signal.removeEventListener('abort',fail)},timer=setTimeout(fail,8000);video.addEventListener('seeked',done,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',fail,{once:true});video.currentTime=time;});}
async function editorLoad(file){
 editorReset();if(!file)return;editNode('editorPanel').classList.remove('hidden');editNode('editorStatus').textContent='Analisando vídeo…';
 if(file.size>120*1024*1024){editNode('editorStatus').textContent='Selecione um arquivo de até 120 MB para editar localmente.';return;}
 const video=document.createElement('video');video.playsInline=true;video.preload='auto';video.muted=true;const s={video,url:URL.createObjectURL(file),controller:new AbortController(),ready:false,frame:0,file};editor=s;video.src=s.url;
 video.addEventListener('loadeddata',()=>{if(editor!==s||!Number.isFinite(video.duration)||video.duration<.25||!video.videoWidth){if(editor===s){s.failed=true;editNode('editorStatus').textContent='Prévia indisponível; você pode enviar o original se tiver até 40 MB.';}return;}editNode('editQuality').value='auto';for(const k of ['editStart','editEnd','editCover'])editNode(k).max=video.duration;editNode('editStart').value=0;editNode('editEnd').value=Math.min(video.duration,179.5);editNode('editCover').value=Math.min(.1,video.duration-.05);editNode('editText').value='';editNode('editFilter').value='normal';editNode('editCompress').checked=file.size>40*1024*1024;s.ready=true;editorState();},{once:true});
 video.addEventListener('seeked',()=>{if(editor===s&&s.ready&&!editorBusy)editorState();});
 video.addEventListener('error',()=>{if(editor===s){s.failed=true;editNode('editorStatus').textContent='Prévia indisponível. Você pode enviar o original de até 40 MB; o servidor ainda validará o formato.'}},{once:true});
}
for(const k of ['editStart','editEnd','editCover','editFilter','editText','editCompress','editQuality'])editNode(k).addEventListener('input',()=>{if(!editor?.ready||editorBusy)return;editor.video.pause();cancelAnimationFrame(editor.frame);if(k==='editStart'||k==='editEnd'){const a=+editNode('editStart').value,b=+editNode('editEnd').value;if(b>a)editNode('editCover').value=Math.max(a,Math.min(b-.05,+editNode('editCover').value));}editorState();if(['editStart','editEnd','editCover'].includes(k)){const time=+editNode(k).value;editor.video.currentTime=Math.min(time,editor.video.duration-.03);}});
editNode('editorPreview').onclick=async()=>{if(!editor?.ready||editorBusy)return;const s=editor;if(!s.video.paused){s.video.pause();return;}try{const p=editorPlan();await editorSeek(s.video,p.start,s.controller.signal);await s.video.play();const frame=()=>{if(editor!==s||s.video.paused)return;editorDraw(s,p);if(s.video.currentTime>=p.end){s.video.pause();return;}s.frame=requestAnimationFrame(frame);};frame();}catch(e){editNode('editorStatus').textContent=e.message;}};
editNode('editorUseCover').onclick=()=>{if(!editor?.ready||editorBusy)return;const t=Math.min(+editNode('editEnd').value-.05,Math.max(+editNode('editStart').value,editor.video.currentTime));editNode('editCover').value=t;editorState();};
async function exportEdited(s,p,progress){
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'))throw Error('Neste navegador, use o vídeo original ou tente pelo Chrome/Edge.');
 if(p.end-p.start>179.5)throw Error('Para exportar, deixe o recorte com até 179,5 segundos.');
 const preview=s.video,video=document.createElement('video'),signal=s.controller.signal,canvas=editNode('editorCanvas'),stream=canvas.captureStream(24);let audioCtx,source,rec,frame=0,timer,started=0,stopped=0;
 try{
  preview.pause();cancelAnimationFrame(s.frame);video.playsInline=true;video.preload='auto';video.src=s.url;
  // Audio is routed from the selected file only, not the microphone.
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Este navegador não consegue exportar áudio.');
  audioCtx=new AC();await audioCtx.resume();source=audioCtx.createMediaElementSource(video);const dest=audioCtx.createMediaStreamDestination();source.connect(dest);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));video.muted=false;
  await new Promise((resolve,reject)=>{if(signal.aborted)return reject(Error('Edição cancelada.'));if(video.readyState>=2)return resolve();const finish=(error)=>{clearTimeout(wait);video.removeEventListener('loadeddata',ok);video.removeEventListener('error',fail);signal.removeEventListener('abort',fail);error?reject(error):resolve()};const ok=()=>finish(),fail=()=>finish(Error('Não foi possível abrir o vídeo para exportação.')),wait=setTimeout(fail,12000);video.addEventListener('loadeddata',ok,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',fail,{once:true});});
  await editorSeek(video,p.start,signal);editorDraw({video},p);
  const chunks=[];let bytes=0;
  rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:exportBitrate(p.end-p.start,p.compress,p.quality),audioBitsPerSecond:96000});
  const output=await new Promise((resolve,reject)=>{
   let done=false;const finish=(error)=>{if(done)return;done=true;stopped=performance.now();video.pause();cancelAnimationFrame(frame);clearTimeout(timer);signal.removeEventListener('abort',abort);if(rec.state!=='inactive')rec.stop();if(error)reject(error);};
   const abort=()=>finish(Error('Edição cancelada.'));
   rec.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;if(bytes>40*1024*1024){finish(Error('A edição ultrapassou 40 MB. Reduza o recorte.'));return;}chunks.push(e.data);}};
   rec.onerror=()=>finish(Error('O navegador não conseguiu exportar o vídeo.'));
   rec.onstop=()=>{if(signal.aborted)return reject(Error('Edição cancelada.'));if(!chunks.length)return reject(Error('Nenhum vídeo foi produzido.'));resolve(new Blob(chunks,{type:'video/webm'}));};
   signal.addEventListener('abort',abort,{once:true});
   const tick=()=>{if(done)return;editorDraw({video},p);progress(Math.min(99,Math.floor((video.currentTime-p.start)/(p.end-p.start)*100)));if(video.ended||video.currentTime>=p.end-.035){finish();return;}frame=requestAnimationFrame(tick);};
   started=performance.now();rec.start(1000);timer=setTimeout(()=>finish(Error('Exportação demorou demais. Mantenha esta janela ativa e tente novamente.')),(p.end-p.start+1)*1000+2500);
   video.play().then(tick).catch(()=>finish(Error('Não foi possível reproduzir para exportar.')));
  });
  const elapsed=(stopped-started)/1000;if(elapsed>180.01||Math.abs(elapsed-(p.end-p.start))>2)throw Error('A reprodução ficou instável. Tente novamente com a janela ativa.');
  const repaired=repairWebmDuration(await output.arrayBuffer(),elapsed);
  if(repaired.length>40*1024*1024)throw Error('O vídeo editado ultrapassou 40 MB.');
  return new File([repaired],'vertice-editado.webm',{type:'video/webm'});
 }finally{clearTimeout(timer);cancelAnimationFrame(frame);video.pause();video.removeAttribute('src');video.load();stream.getTracks().forEach(t=>t.stop());if(rec?.state==='recording')rec.stop();try{source?.disconnect();await audioCtx?.close()}catch{}}
}

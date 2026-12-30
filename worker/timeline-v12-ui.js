// Files and project data remain local. Only the finished file is passed to the normal publish flow.
let v12Project=null,v12Session=null;
const tn=id=>editNode(id);
const v12Status=message=>{tn('v12Status').textContent=message;};
const v12Num=n=>Number(n).toFixed(2).replace(/\.?0+$/,'');
function v12Active(){return !!v12Project;}
function v12DisposeMedia(media){if(!media)return;media.pause();media.removeAttribute('src');media.load();}
function v12Stop(){v12Session?.controller.abort();}
function v12ExitFull(){if(document.fullscreenElement===tn('v12PreviewWrap'))document.exitFullscreen().catch(()=>{});tn('v12PreviewWrap').classList.remove('v12-theater');tn('v12Fullscreen').textContent='Tela cheia';}
function v12Reset(){
 const p=v12Project;v12Project=null;v12Stop();v12ExitFull();
 if(p){v12Busy(false);p.controller.abort();for(const c of p.clips)URL.revokeObjectURL(c.url);if(p.audio)URL.revokeObjectURL(p.audio.url);editorSetBusy(false);}
 tn('v12Panel').classList.add('hidden');tn('v12ClipFile').value='';tn('v12AudioFile').value='';tn('v12Clips').innerHTML='';tn('v12Cues').innerHTML='';tn('v12AudioInfo').innerHTML='';tn('v12Progress').value=0;tn('v12Playhead').textContent='0 s';tn('v12Duration').textContent='—';tn('v12Canvas').width=360;tn('v12Canvas').height=640;
}
function v12CurrentPlan(){
 const p=v12Project;if(!p)throw Error('Abra a montagem primeiro.');
 return v12Plan(p.clips,p.cues,{template:tn('v12Template').value,transition:tn('v12Transition').value,quality:tn('v12Quality').value,audio:p.audio});
}
function v12RefreshStatus(){
 if(!v12Project)return;
 try{const p=v12CurrentPlan();v12Status(p.segments.length+' clipe(s) · '+v12Num(p.total)+' s · '+p.width+' × '+p.height);tn('v12Duration').textContent=v12Num(p.total)+' s';}
 catch(e){v12Status(e.message);tn('v12Duration').textContent='—';}
}
function v12DrawList(){
 const p=v12Project;if(!p)return;
 tn('v12Clips').innerHTML=p.clips.length?p.clips.map((c,i)=>'<article class="v12-clip"><div class="v12-clip-head"><b>'+String(i+1).padStart(2,'0')+'</b><div><strong>'+esc(c.name)+'</strong><small>'+v12Num(c.duration)+' s originais</small></div><div class="row"><button type="button" class="ghost" data-v12-move="-1" data-id="'+c.id+'" '+(i===0?'disabled':'')+' aria-label="Mover clipe para trás">↑</button><button type="button" class="ghost" data-v12-move="1" data-id="'+c.id+'" '+(i===p.clips.length-1?'disabled':'')+' aria-label="Mover clipe para frente">↓</button><button type="button" class="ghost" data-v12-remove="'+c.id+'">Remover</button></div></div><div class="v12-fields"><label class="field">Início (s)<input type="number" min="0" step="any" value="'+c.from+'" data-v12-clip="from" data-id="'+c.id+'"></label><label class="field">Fim (s)<input type="number" min=".25" step="any" value="'+c.to+'" data-v12-clip="to" data-id="'+c.id+'"></label><label class="field">Volume (%)<input type="number" min="0" max="100" step="any" value="'+Math.round(c.volume*100)+'" data-v12-clip="volume" data-id="'+c.id+'"></label><label class="field">Enquadramento<select data-v12-clip="framing" data-id="'+c.id+'">'+[['contain','Mostrar inteiro'],['cover','Preencher tela (corte central)'],['blur','Fundo desfocado']].map(([v,l])=>'<option value="'+v+'" '+((c.framing||'contain')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="field">Espelhar horizontalmente<select data-v12-clip="mirror" data-id="'+c.id+'"><option value="no" '+(!c.mirror?'selected':'')+'>Não</option><option value="yes" '+(c.mirror?'selected':'')+'>Sim</option></select></label></div></article>').join(''):'<p class="notice">Selecione clipes para iniciar sua linha do tempo.</p>';
 tn('v12Cues').innerHTML=p.cues.map((c,i)=>'<article class="v12-cue"><div class="row"><strong>Texto '+(i+1)+'</strong><button type="button" class="ghost" data-v12-delete-cue="'+c.id+'">Remover</button></div><label class="field">Texto<input maxlength="100" value="'+esc(c.text)+'" data-v12-cue="text" data-id="'+c.id+'"></label><div class="v12-fields"><label class="field">Aparecer (s)<input type="number" min="0" step="any" value="'+c.from+'" data-v12-cue="from" data-id="'+c.id+'"></label><label class="field">Desaparecer (s)<input type="number" min="0" step="any" value="'+c.to+'" data-v12-cue="to" data-id="'+c.id+'"></label><label class="field">Posição<select data-v12-cue="position" data-id="'+c.id+'">'+[['top','Superior'],['center','Centro'],['bottom','Inferior']].map(([v,l])=>'<option value="'+v+'" '+(c.position===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="field">Estilo<select data-v12-cue="style" data-id="'+c.id+'">'+[['outline','Branco'],['yellow','Amarelo'],['boxed','Fundo escuro'],['light','Fundo claro']].map(([v,l])=>'<option value="'+v+'" '+(c.style===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label></div></article>').join('');
 tn('v12AudioInfo').innerHTML=p.audio?'<div class="row"><strong>'+esc(p.audio.name)+'</strong><button type="button" class="ghost" id="v12RemoveAudio">Remover áudio</button></div><div class="v12-fields"><label class="field">Começar no áudio (s)<input type="number" min="0" step="any" id="v12AudioOffset" value="'+p.audio.offset+'"></label><label class="field">Volume do áudio (%)<input type="number" min="0" max="100" step="any" id="v12AudioVolume" value="'+Math.round(p.audio.volume*100)+'"></label></div>':'<p class="notice">Opcional: escolha seu próprio arquivo de áudio. Não há biblioteca de músicas.</p>';
 v12RefreshStatus();
}
function v12Wait(media,event,signal,ready,timeout=12000){
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(Error('Montagem cancelada.'));if(ready())return resolve();
  const finish=error=>{clearTimeout(timer);media.removeEventListener(event,ok);media.removeEventListener('error',fail);signal.removeEventListener('abort',abort);error?reject(error):resolve();},ok=()=>finish(),fail=()=>finish(Error('Arquivo de mídia incompatível ou indisponível.')),abort=()=>finish(Error('Montagem cancelada.')),timer=setTimeout(()=>finish(Error('Não foi possível carregar a mídia.')),timeout);
  media.addEventListener(event,ok,{once:true});media.addEventListener('error',fail,{once:true});signal.addEventListener('abort',abort,{once:true});
 });
}
async function v12Metadata(file,kind,signal){
 const url=URL.createObjectURL(file),media=document.createElement(kind);media.preload='metadata';media.playsInline=true;media.src=url;
 try{await v12Wait(media,'loadedmetadata',signal,()=>media.readyState>=1);if(!Number.isFinite(media.duration)||media.duration<.25||(kind==='video'&&!media.videoWidth))throw Error('Não foi possível ler a duração deste arquivo.');return {id:crypto.randomUUID(),name:file.name,size:file.size,file,url,duration:media.duration};}
 catch(e){URL.revokeObjectURL(url);throw e;}finally{v12DisposeMedia(media);}
}
function v12Busy(value){
 const panel=tn('v12Panel');panel.querySelectorAll('input,select,button').forEach(el=>{if(!['v12Stop','v12Fullscreen','v12Close'].includes(el.id)){if(value){el.dataset.v12WasDisabled=el.disabled?'1':'0';el.disabled=true;}else if(el.dataset.v12WasDisabled!==undefined){el.disabled=el.dataset.v12WasDisabled==='1';delete el.dataset.v12WasDisabled;}}});
 tn('v12Stop').classList.toggle('hidden',!value);
}
tn('v12Open').onclick=()=>{
 if(editorBusy||v12Project)return;
 v11CameraReset();editor?.video.pause();editorSetBusy(true);v12Project={controller:new AbortController(),clips:[],cues:[],audio:null,loading:false};tn('v12Panel').classList.remove('hidden');tn('v12Template').value='vertical';tn('v12Transition').value='cut';tn('v12Quality').value='540';v12DrawList();
};
tn('v12Close').onclick=()=>{if(v12Project&&(v12Project.clips.length||v12Project.audio||v12Session)&&!confirm('Fechar a montagem? Só o projeto salvo neste dispositivo será mantido. O arquivo selecionado anteriormente não será alterado.'))return;v12Reset();};
tn('v12Template').onchange=()=>{const t=V12_TEMPLATES[tn('v12Template').value];tn('v12Transition').value=t.transition;v12RefreshStatus();};
for(const id of ['v12Transition','v12Quality'])tn(id).onchange=v12RefreshStatus;
tn('v12ClipFile').onchange=async e=>{
 const p=v12Project,files=[...e.target.files];e.target.value='';if(!p||p.loading||v12Session||!files.length)return;
 if(p.clips.length+files.length>V12_MAX_CLIPS||files.some(f=>f.size>120*1024*1024)||p.clips.reduce((n,c)=>n+c.size,0)+files.reduce((n,f)=>n+f.size,0)>V12_MAX_INPUT){v12Status('Use até 6 clipes, 120 MB cada e 240 MB somados.');return;}
 p.loading=true;v12Busy(true);tn('v12Stop').classList.add('hidden');v12Status('Analisando clipes…');let error='';
 try{for(const file of files){try{const c=await v12Metadata(file,'video',p.controller.signal);if(v12Project!==p){URL.revokeObjectURL(c.url);return;}const used=p.clips.reduce((n,x)=>n+Math.max(0,x.to-x.from),0),remaining=Math.max(.25,V12_MAX_SECONDS-used);p.clips.push({...c,from:0,to:Math.min(c.duration,remaining),volume:1});}catch(e){if(v12Project!==p)return;error=e.message;}}}finally{if(v12Project===p){p.loading=false;v12Busy(false);v12DrawList();if(error)v12Status('Alguns arquivos não foram adicionados: '+error);}}
};
tn('v12AudioFile').onchange=async e=>{
 const p=v12Project,file=e.target.files[0];e.target.value='';if(!p||p.loading||v12Session||!file)return;if(file.size>V12_MAX_AUDIO){v12Status('Escolha um áudio próprio de até 30 MB.');return;}
 p.loading=true;v12Busy(true);tn('v12Stop').classList.add('hidden');v12Status('Analisando áudio…');
 try{const a=await v12Metadata(file,'audio',p.controller.signal);if(v12Project!==p){URL.revokeObjectURL(a.url);return;}if(p.audio)URL.revokeObjectURL(p.audio.url);p.audio={...a,offset:0,volume:.35};v12DrawList();}
 catch(e){if(v12Project===p)v12Status(e.message);}finally{if(v12Project===p){p.loading=false;v12Busy(false);}}
};
tn('v12AddCue').onclick=()=>{
 const p=v12Project;if(!p||p.loading||v12Session)return;if(p.cues.length>=8){v12Status('Limite de 8 textos.');return;}
 const total=p.clips.reduce((n,c)=>n+Math.max(0,c.to-c.from),0),from=Math.max(0,...p.cues.map(c=>Number(c.to)||0));if(total-from<.1){v12Status('Não há tempo livre depois do último texto. Ajuste os intervalos.');return;}
 p.cues.push({id:crypto.randomUUID(),text:'',from,to:Math.min(total,from+3),position:'bottom',style:V12_TEMPLATES[tn('v12Template').value].textStyle});v12DrawList();
};
tn('v12Panel').addEventListener('change',e=>{
 const p=v12Project,b=e.target;if(!p||p.loading||v12Session)return;
 if(b.dataset.v12Clip){const c=p.clips.find(x=>x.id===b.dataset.id);if(c)c[b.dataset.v12Clip]=b.dataset.v12Clip==='framing'?b.value:b.dataset.v12Clip==='mirror'?b.value==='yes':b.value===''?NaN:b.dataset.v12Clip==='volume'?Number(b.value)/100:Number(b.value);}
 if(b.dataset.v12Cue){const c=p.cues.find(x=>x.id===b.dataset.id);if(c)c[b.dataset.v12Cue]=['text','position','style'].includes(b.dataset.v12Cue)?b.value:b.value===''?NaN:Number(b.value);}
 if(b.id==='v12AudioOffset'&&p.audio)p.audio.offset=b.value===''?NaN:Number(b.value);
 if(b.id==='v12AudioVolume'&&p.audio)p.audio.volume=b.value===''?NaN:Number(b.value)/100;
 v12RefreshStatus();
});
tn('v12Panel').addEventListener('click',e=>{
 const p=v12Project,b=e.target.closest('[data-v12-move],[data-v12-remove],[data-v12-delete-cue],#v12RemoveAudio');if(!p||!b||p.loading||v12Session)return;
 if(b.dataset.v12Move){const i=p.clips.findIndex(c=>c.id===b.dataset.id),j=i+Number(b.dataset.v12Move);if(i>=0&&j>=0&&j<p.clips.length)[p.clips[i],p.clips[j]]=[p.clips[j],p.clips[i]];}
 if(b.dataset.v12Remove){const i=p.clips.findIndex(c=>c.id===b.dataset.v12Remove);if(i>=0){URL.revokeObjectURL(p.clips[i].url);p.clips.splice(i,1);}}
 if(b.dataset.v12DeleteCue)p.cues=p.cues.filter(c=>c.id!==b.dataset.v12DeleteCue);
 if(b.id==='v12RemoveAudio'&&p.audio){URL.revokeObjectURL(p.audio.url);p.audio=null;}
 v12DrawList();
});
tn('v12Fullscreen').onclick=async()=>{
 const w=tn('v12PreviewWrap');if(document.fullscreenElement===w||w.classList.contains('v12-theater')){v12ExitFull();return;}
 try{if(!w.requestFullscreen)throw Error();await w.requestFullscreen();}catch{w.classList.add('v12-theater');}
 tn('v12Fullscreen').textContent='Sair da tela cheia';
};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&!tn('v12PreviewWrap').classList.contains('v12-theater'))tn('v12Fullscreen').textContent='Tela cheia';});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&v12Session)v12Stop();});
window.addEventListener('pagehide',()=>{if(v12Project)v12Reset();});
function v12DrawFrame(canvas,plan,segment,video,t){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 ctx.fillStyle=plan.template.background;ctx.fillRect(0,0,w,h);
 const fit=v12Fit(video.videoWidth,video.videoHeight,w,h,segment.framing==='cover'?'cover':'contain');
 if(fit&&video.readyState>=2){
  ctx.save();if(segment.mirror){ctx.translate(w,0);ctx.scale(-1,1);}
  if(segment.framing==='blur'){const bg=v12Fit(video.videoWidth,video.videoHeight,w,h,'cover');ctx.filter='blur('+Math.max(6,Math.round(Math.min(w,h)*.035))+'px) brightness(0.65)';ctx.drawImage(video,bg.x-15,bg.y-15,bg.width+30,bg.height+30);}
  ctx.filter=EDIT_FILTERS[plan.template.filter]||'none';ctx.drawImage(video,fit.x,fit.y,fit.width,fit.height);ctx.restore();
 }
 const fade=v12Fade(plan,segment,t);
 if(fade>0){ctx.globalAlpha=fade;ctx.fillStyle=plan.transition==='white'?'#fff':'#000';ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;}
 const cue=v12TextAt(plan,t);if(!cue)return;
 const style=V11_STYLES[cue.style]||V11_STYLES.outline,font=Math.max(15,Math.round(Math.min(w,h)*.063));
 ctx.font='700 '+font+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 const lines=[];let line='';for(const word of cue.text.split(/\s+/)){const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>w*.84){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);
 const step=font*1.28,half=lines.length*step/2,anchor={top:.17,center:.5,bottom:.81}[cue.position],y=Math.max(half,Math.min(h-half,h*anchor))-(lines.length-1)*step/2;
 ctx.lineWidth=Math.max(2,font*.12);ctx.strokeStyle=style.stroke;ctx.fillStyle=style.fill;
 lines.forEach((l,i)=>{const yy=y+i*step;if(style.box){const width=Math.min(w*.9,ctx.measureText(l).width+font*.7);ctx.fillStyle=cue.style==='light'?'rgba(255,255,255,.92)':'rgba(0,0,0,.85)';ctx.fillRect((w-width)/2,yy-step*.49,width,step*.98);ctx.fillStyle=style.fill;}else ctx.strokeText(l,w/2,yy,w*.85);ctx.fillText(l,w/2,yy,w*.85);});
}
function v12Await(promise,signal,ms=10000){
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(Error('Montagem cancelada.'));
  const finish=(error,value)=>{clearTimeout(timer);signal.removeEventListener('abort',abort);error?reject(error):resolve(value);},abort=()=>finish(Error('Montagem cancelada.')),timer=setTimeout(()=>finish(Error('O navegador não conseguiu iniciar a reprodução.')),ms);
  signal.addEventListener('abort',abort,{once:true});Promise.resolve(promise).then(v=>finish(null,v),e=>finish(e));
 });
}
function v12PlaySegment(session,entry,plan,canvas,onProgress){
 const {media,segment,gain}=entry,signal=session.controller.signal;
 return new Promise((resolve,reject)=>{
  let frame=0,done=false;
  const finish=error=>{if(done)return;done=true;cancelAnimationFrame(frame);clearTimeout(timer);signal.removeEventListener('abort',abort);media.removeEventListener('error',fail);media.pause();gain.gain.value=0;error?reject(error):resolve();};
  const abort=()=>finish(Error(session.error||'Montagem cancelada.')),fail=()=>finish(Error('Não foi possível reproduzir o clipe '+(segment.index+1)+'.')),timer=setTimeout(()=>finish(Error('A reprodução ficou lenta. Mantenha a janela ativa e tente novamente.')),(segment.length+3)*1000);
  const tick=()=>{if(done)return;if(signal.aborted)return abort();try{
   const local=Math.max(0,Math.min(segment.length,media.currentTime-segment.from)),t=segment.start+local;
   v12DrawFrame(canvas,plan,segment,media,Math.min(t,plan.total-.0001));
   gain.gain.value=segment.volume*(1-v12Fade(plan,segment,t));onProgress(t);
   if(media.ended&&local<segment.length-.15)return fail();
   if(media.ended||media.currentTime>=segment.to-.025){if(segment.index<plan.segments.length-1)v12DrawFrame(canvas,plan,segment,media,segment.end);finish();return;}
   frame=requestAnimationFrame(tick);
  }catch(e){finish(e);}};
  if(signal.aborted)return abort();signal.addEventListener('abort',abort,{once:true});media.addEventListener('error',fail,{once:true});
  gain.gain.value=segment.volume*(1-v12Fade(plan,segment,segment.start));media.play().then(tick).catch(fail);
 });
}
async function v12Run(exportFile){
 const project=v12Project;if(!project||project.loading||v12Session)return;
 let plan;try{plan=v12CurrentPlan();}catch(e){v12Status(e.message);return;}
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC||exportFile&&(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'))){v12Status('A montagem requer um navegador compatível com Web Audio e exportação WebM, como Chrome ou Edge.');return;}
 const session={controller:new AbortController(),error:null},signal=session.controller.signal;v12Session=session;
 const canvas=tn('v12Canvas'),owned=new Set(),chunks=[];let ctx,stream,recorder,recording,bytes=0,started=0,stopped=0,timeout,result=null;
 const alive=()=>v12Project===project&&v12Session===session&&!signal.aborted;
 v12Busy(true);v12Status('Preparando mídia local…');const previewScale=!exportFile?Math.min(1,360/Math.min(plan.width,plan.height)):1;canvas.width=Math.round(plan.width*previewScale);canvas.height=Math.round(plan.height*previewScale);
 const progress=t=>{if(alive()){tn('v12Playhead').textContent=v12Num(Math.min(t,plan.total))+' / '+v12Num(plan.total)+' s';tn('v12Progress').value=Math.min(t,plan.total)/plan.total;}};
 try{
  ctx=new AC();await v12Await(ctx.resume(),signal);if(!alive())throw Error('Montagem cancelada.');
  const mixer=ctx.createDynamicsCompressor(),master=ctx.createGain();master.gain.value=.92;mixer.connect(master);
  if(exportFile){const dest=ctx.createMediaStreamDestination();master.connect(dest);stream=canvas.captureStream(24);dest.stream.getAudioTracks().forEach(track=>stream.addTrack(track));}else master.connect(ctx.destination);
  const prepare=async (source,kind,offset)=>{
   const media=document.createElement(kind);owned.add(media);media.preload='auto';media.playsInline=true;media.src=source.url;
   const node=ctx.createMediaElementSource(media),gain=ctx.createGain();gain.gain.value=0;node.connect(gain);gain.connect(mixer);
   await v12Wait(media,'loadeddata',signal,()=>media.readyState>=2);await editorSeek(media,offset,signal);if(!alive())throw Error('Montagem cancelada.');return {media,gain,node};
  };
  // Prepare only the active clip plus its immediate successor; release each decoder after use.
  const prepareSegment=async segment=>({...await prepare(project.clips[segment.index],'video',segment.from),segment});
  let entry=await prepareSegment(plan.segments[0]);
  let audio=null;if(plan.audio){audio=await prepare(project.audio,'audio',plan.audio.offset);audio.gain.gain.value=plan.audio.volume;}
  if(!alive())throw Error('Montagem cancelada.');
  v12DrawFrame(canvas,plan,entry.segment,entry.media,0);
  if(exportFile){
   recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:exportBitrate(plan.total,true,plan.quality),audioBitsPerSecond:96000});
   recording=new Promise(resolve=>{recorder.ondataavailable=e=>{if(!e.data.size)return;bytes+=e.data.size;if(bytes>40*1024*1024){session.error='A montagem ficou maior que 40 MB. Reduza a duração ou qualidade.';session.controller.abort();return;}chunks.push(e.data);};recorder.onerror=()=>{session.error='Falha na exportação do navegador.';session.controller.abort();resolve(false);};recorder.onstop=()=>resolve(true);});
   recorder.start(1000);
  }
  started=performance.now();timeout=setTimeout(()=>{session.error='A montagem não conseguiu manter a duração. Tente com menos clipes.';session.controller.abort();},(plan.total+3)*1000);
  v12Status(exportFile?'Exportando em tempo real. Mantenha esta janela aberta.':'Reproduzindo a prévia local.');
  if(audio)await v12Await(audio.media.play(),signal,3000);
  for(let i=0;i<plan.segments.length;i++){
   if(!alive())throw Error(session.error||'Montagem cancelada.');
   const next=i+1<plan.segments.length?prepareSegment(plan.segments[i+1]).then(value=>({value}),error=>({error})):null;
   await v12PlaySegment(session,entry,plan,canvas,progress);
   v12DisposeMedia(entry.media);owned.delete(entry.media);try{entry.node?.disconnect();entry.gain?.disconnect()}catch{}
   if(next){const prepared=await next;if(prepared.error)throw prepared.error;entry=prepared.value;}
  }
  stopped=performance.now();clearTimeout(timeout);for(const media of owned)media.pause();if(!alive())throw Error(session.error||'Montagem cancelada.');
  if(exportFile){
   recorder.stop();const ok=await v12Await(recording,signal,8000);if(!ok||!alive()||!chunks.length)throw Error(session.error||'Não foi possível concluir a exportação.');
   const elapsed=(stopped-started)/1000;
   if(elapsed>179.5||Math.abs(elapsed-plan.total)>2)throw Error('A duração exportada ficou instável. Tente novamente.');
   const fixed=repairWebmDuration(await new Blob(chunks,{type:'video/webm'}).arrayBuffer(),elapsed);if(!alive())throw Error('Montagem cancelada.');if(fixed.length>40*1024*1024)throw Error('O arquivo ultrapassou 40 MB.');
   result=new File([fixed],'yourclips-montagem.webm',{type:'video/webm'});
  }else{progress(plan.total);v12Status('Prévia concluída. Exporte para usar a montagem na publicação.');}
 }catch(e){session.controller.abort();if(v12Project===project)v12Status(session.error||e.message);}
 finally{
  clearTimeout(timeout);for(const media of owned)v12DisposeMedia(media);try{if(recorder?.state==='recording')recorder.stop();}catch{}stream?.getTracks().forEach(t=>t.stop());try{await ctx?.close();}catch{}
  if(v12Session===session){v12Session=null;if(v12Project===project)v12Busy(false);}
 }
 if(result&&v12Project===project&&!signal.aborted){v12Reset();v11CapturedFile=result;tn('file').value='';tn('file').required=false;tn('fileLabel').textContent=result.name;tn('uploadStatus').textContent='Montagem exportada localmente. Confira, dê um título e publique quando quiser.';editorLoad(result);}
}
tn('v12Preview').onclick=()=>v12Run(false);
tn('v12Export').onclick=()=>v12Run(true);
tn('v12Stop').onclick=v12Stop;

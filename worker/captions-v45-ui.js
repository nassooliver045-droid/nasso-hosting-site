// V45: draft-only captions. Automatic timing is approximate and must be reviewed.
function v45Timestamp(ms){
 ms=Math.max(0,Math.min(180000,Math.round(ms)));
 return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
function v45Plain(text){return String(text||'').replace(/[<>]/g,'').replace(/-->/g,'→').replace(/\s+/g,' ').trim();}
function v45DraftVtt(text,duration){
 const ms=Math.floor(Number(duration)*1000),plain=v45Plain(text);
 if(!plain||plain.length>12000||!Number.isFinite(ms)||ms<500||ms>180000)throw Error('Informe texto de até 12 mil caracteres e duração de 0,5 a 180 segundos.');
 const words=plain.split(' '),chunks=[];let chunk='';
 for(const word of words){if(word.length>90)throw Error('Divida palavras muito extensas.');if(chunk&&(chunk.length+word.length+1>70||chunk.split(' ').length>=9)){chunks.push(chunk);chunk='';}chunk+=(chunk?' ':'')+word;}if(chunk)chunks.push(chunk);
 if(chunks.length>200||chunks.length*350>ms)throw Error('Texto longo demais para esta duração. Reduza ou sincronize manualmente.');
 const total=chunks.reduce((n,x)=>n+x.length,0);let cursor=0;
 return 'WEBVTT\n\n'+chunks.map((x,i)=>{const remaining=chunks.length-i-1,end=i===chunks.length-1?ms:Math.min(ms-remaining*350,cursor+Math.max(350,Math.round(ms*x.length/total)));const cue=v45Timestamp(cursor)+' --> '+v45Timestamp(end)+'\n'+x;cursor=end;return cue;}).join('\n\n')+'\n';
}
async function v45RecognitionFile(file,signal,status){
 if(signal.aborted)throw Error('Cancelado.');
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition,AC=window.AudioContext||window.webkitAudioContext;
 if(!SR||!AC||typeof SR.available!=='function'||!('processLocally' in SR.prototype))throw Error('Seu navegador não oferece reconhecimento local compatível. Use o texto transcrito abaixo.');
 const opts={langs:['pt-BR'],processLocally:true};if(await SR.available(opts)!=='available')throw Error('Pacote local pt-BR indisponível ou não instalado. Use o texto transcrito abaixo.');
 if(signal.aborted)throw Error('Cancelado.');
 if(!file||file.size>40*1024*1024||!/^video\//.test(file.type))throw Error('Escolha o mesmo vídeo final, de até 40 MB.');
 const video=document.createElement('video'),url=URL.createObjectURL(file);let ctx,track,rec,timer;
 try{
  video.src=url;video.preload='auto';video.playsInline=true;
  await new Promise((resolve,reject)=>{let t;const clean=()=>{clearTimeout(t);video.removeEventListener('loadedmetadata',ok);video.removeEventListener('error',fail);signal.removeEventListener('abort',fail)};const ok=()=>{clean();resolve()},fail=()=>{clean();reject(Error('Não foi possível abrir o vídeo.'))};if(signal.aborted)return fail();if(video.readyState>=1)return ok();video.addEventListener('loadedmetadata',ok,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',fail,{once:true});t=setTimeout(fail,10000)});
  if(!Number.isFinite(video.duration)||video.duration<.5||video.duration>180)throw Error('Use vídeo de até três minutos.');
  ctx=new AC();await Promise.race([ctx.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Áudio local bloqueado pelo navegador. Use o texto transcrito.')),5000))]);if(signal.aborted)throw Error('Cancelado.');
  const source=ctx.createMediaElementSource(video),destination=ctx.createMediaStreamDestination();source.connect(destination);track=destination.stream.getAudioTracks()[0];
  if(!track||track.readyState!=='live')throw Error('Faixa de áudio indisponível.');
  rec=new SR();rec.processLocally=true;rec.lang='pt-BR';rec.continuous=true;rec.interimResults=false;
  const text=await new Promise((resolve,reject)=>{
   let finished=false,parts=[],ended=false;
   const finish=(err)=>{if(finished)return;finished=true;signal.removeEventListener('abort',abort);clearTimeout(timer);video.pause();if(err)reject(Error(err));else resolve(parts.join(' '));};
   const abort=()=>{try{rec.abort()}catch{}finish('Cancelado.')};signal.addEventListener('abort',abort,{once:true});
   rec.onstart=()=>{if(finished||signal.aborted)return abort();status('Reconhecendo áudio localmente; aguarde a reprodução completa.');video.play().catch(()=>finish('Navegador bloqueou a reprodução. Use o texto transcrito.'));};
   rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)parts.push(e.results[i][0].transcript);};
   rec.onerror=e=>finish('Reconhecimento local indisponível ('+e.error+'). Use o texto transcrito.');
   rec.onend=()=>finish(ended?null:'Reconhecimento encerrou antes do final. Use o texto transcrito.');
   video.onended=()=>{ended=true;try{rec.stop()}catch{finish(null);}};
   timer=setTimeout(()=>finish('Tempo limite de reconhecimento atingido.'),(video.duration+20)*1000);
   if(signal.aborted)return abort();
   try{rec.start(track)}catch{finish('Este navegador não aceita a faixa de áudio selecionada. Use o texto transcrito.');}
  });
  if(!v45Plain(text))throw Error('Nenhuma fala reconhecida.');
  return {text,duration:video.duration};
 }finally{clearTimeout(timer);try{rec?.abort()}catch{}video.pause();track?.stop();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);if(ctx)await ctx.close().catch(()=>{});}
}
function mountV45CaptionTools(d,v){
 const box=document.createElement('section');box.className='v29-share';box.innerHTML='<h3>Gerar rascunho de legendas</h3><p class="notice">Reconhecimento local experimental em navegadores compatíveis, com pacote português instalado. Se pedir acesso ao microfone, negue. Escolha somente o arquivo final correspondente ao vídeo publicado. Nada é salvo automaticamente.</p><label class="field">Vídeo final local<input id="v45File" type="file" accept="video/mp4,video/webm,video/quicktime"></label><button class="ghost" id="v45Recognize">Reconhecer fala localmente</button><label class="field">Texto transcrito (revise ou cole)<textarea id="v45Transcript" maxlength="12000" rows="4"></textarea></label><label class="field">Duração final em segundos<input id="v45Duration" type="number" min="0.5" max="180" step="0.01"></label><button class="ghost" id="v45Draft">Gerar tempos aproximados</button><p class="notice" id="v45Status" role="status">Revise a transcrição e os tempos antes de salvar.</p>';
 d.querySelector('.v6-caption').prepend(box);const find=id=>box.querySelector('#'+id),status=t=>{if(box.isConnected)find('v45Status').textContent=t;},duration=find('v45Duration');
 if(Number(v.duration_seconds)>0)duration.value=Math.min(180,Number(v.duration_seconds)).toFixed(2);
 const draft=()=>{try{const value=v45DraftVtt(find('v45Transcript').value,duration.value);if($('#v6VttText').value.trim()&&!confirm('Substituir o rascunho WebVTT atual?'))return;$('#v6VttText').value=value;status('Rascunho criado. Os tempos são aproximados; revise no WebVTT antes de salvar.');}catch(e){status(e.message)}};
 let controller=null;
 find('v45Draft').onclick=draft;
 find('v45Recognize').onclick=async()=>{const b=find('v45Recognize'),file=find('v45File').files[0];if(!file)return status('Selecione o vídeo final.');if(!confirm('Reconhecer a fala deste arquivo no dispositivo? Se o navegador pedir microfone, negue.'))return;
 b.disabled=true;controller=new AbortController();try{const r=await v45RecognitionFile(file,controller.signal,status);if(!box.isConnected||controller.signal.aborted)return;if(Number(v.duration_seconds)>0&&Math.abs(Number(v.duration_seconds)-r.duration)>Math.max(2,Number(v.duration_seconds)*.05))return status('A duração do arquivo não corresponde à do vídeo publicado. Escolha o arquivo final correto.');find('v45Transcript').value=r.text.slice(0,12000);duration.value=r.duration.toFixed(2);status('Transcrição experimental pronta. Revise o texto e gere tempos aproximados.');}catch(e){status(e.message)}finally{b.disabled=false;controller=null;}};
 d.addEventListener('close',()=>controller?.abort(),{once:true});
}

// Local project plan: original template presets, ordered clips and non-overlapping text cues.
const V12_MAX_CLIPS=6,V12_MAX_SECONDS=178,V12_MAX_INPUT=240*1024*1024,V12_MAX_AUDIO=30*1024*1024;
const V12_TEMPLATES={
 vertical:{label:'Vertical essencial',ratio:'9:16',background:'#08090b',filter:'normal',transition:'cut',textStyle:'outline'},
 square:{label:'Quadrado luminoso',ratio:'1:1',background:'#f1eee7',filter:'soft',transition:'white',textStyle:'light'},
 wide:{label:'Cinema panorâmico',ratio:'16:9',background:'#101216',filter:'cinema',transition:'black',textStyle:'boxed'}
};
function v12Plan(clips,cues,options={}){
 if(!Array.isArray(clips)||!clips.length||clips.length>V12_MAX_CLIPS)throw Error('Adicione de 1 a 6 clipes.');
 if(!Array.isArray(cues)||cues.length>8)throw Error('Use até 8 textos.');
 const template=Object.hasOwn(V12_TEMPLATES,options.template)?V12_TEMPLATES[options.template]:null;if(!template)throw Error('Modelo inválido.');
 const transition=options.transition??template.transition;if(!['cut','black','white'].includes(transition))throw Error('Transição inválida.');
 const quality=String(options.quality??'540');if(!['360','540','720'].includes(quality))throw Error('Qualidade inválida.');
 let total=0,bytes=0;
 const segments=clips.map((clip,index)=>{
  const duration=Number(clip.duration),from=Number(clip.from),to=Number(clip.to),volume=Number(clip.volume),size=Number(clip.size);
  if(![duration,from,to,volume,size].every(Number.isFinite)||duration<=0||from<0||to>duration+.001||to-from<.25||volume<0||volume>1||size<0||size>120*1024*1024)throw Error('Revise o recorte e o volume do clipe '+(index+1)+'.');
  const framing=clip.framing??'contain';if(!['contain','cover','blur'].includes(framing))throw Error('Enquadramento inválido.');
  const length=Math.min(to,duration)-from,segment={framing,mirror:clip.mirror===true,id:clip.id,from,to:Math.min(to,duration),volume,length,start:total,end:total+length,index};
  total+=length;bytes+=size;return segment;
 });
 if(total>V12_MAX_SECONDS+.001)throw Error('A montagem deve ter até 178 segundos para reservar margem de exportação.');
 if(bytes>V12_MAX_INPUT)throw Error('Os clipes somados devem ocupar até 240 MB.');
 let audio=null;
 if(options.audio){
  const a=options.audio,duration=Number(a.duration),offset=Number(a.offset),volume=Number(a.volume),size=Number(a.size);
  if(![duration,offset,volume,size].every(Number.isFinite)||duration<=0||offset<0||offset>=duration||volume<0||volume>1||size<0||size>V12_MAX_AUDIO)throw Error('Revise o início e volume do áudio importado.');
  audio={offset,volume};
 }
 const texts=cues.map(c=>{
  const text=String(c.text??'').trim(),from=Number(c.from),to=Number(c.to);
  if(!text||text.length>100||!Number.isFinite(from)||!Number.isFinite(to)||from<0||to-from<.1||to>total+.001)throw Error('Revise o texto e seu intervalo na linha do tempo.');
  return {text,from,to:Math.min(total,to),position:['top','center','bottom'].includes(c.position)?c.position:'bottom',style:['outline','yellow','boxed','light'].includes(c.style)?c.style:template.textStyle};
 }).sort((a,b)=>a.from-b.from);
 if(texts.some((c,i)=>i&&c.from<texts[i-1].to-.001))throw Error('Os intervalos dos textos não devem se sobrepor.');
 const edge=Number(quality),long=Math.floor(edge*16/9/2)*2;
 const dimensions=template.ratio==='9:16'?{width:edge,height:long}:template.ratio==='16:9'?{width:long,height:edge}:{width:edge,height:edge};
 return {segments,total,texts,audio,transition,template,quality,...dimensions};
}
function v12Fade(plan,segment,time){
 if(plan.transition==='cut'||plan.segments.length<2)return 0;
 const length=segment.length,edge=Math.min(.30,length/3),local=Math.max(0,Math.min(length,time-segment.start));
 return Math.max(0,segment.index>0?1-local/edge:0,segment.index<plan.segments.length-1?1-(length-local)/edge:0);
}
function v12TextAt(plan,t){return plan.texts.find(c=>t>=c.from&&t<c.to)||null;}
function v12Fit(sw,sh,dw,dh,mode='contain'){
 if(![sw,sh,dw,dh].every(n=>Number.isFinite(n)&&n>0))return null;
 const scale=(mode==='cover'?Math.max:Math.min)(dw/sw,dh/sh),width=sw*scale,height=sh*scale;
 return {x:(dw-width)/2,y:(dh-height)/2,width,height};
}

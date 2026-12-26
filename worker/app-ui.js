let analyticsDays=28,analyticsSequence=0,installPrompt=null;
const formatMetric=n=>Number(n||0).toLocaleString('pt-BR');
async function loadCreatorAnalytics(){
 const slot=$('#creatorAnalytics');if(!slot)return;
 if(!me){slot.innerHTML='<div class="analytics-panel"><p>Entre para ver as métricas do seu canal.</p></div>';return;}
 const seq=++analyticsSequence;
 slot.innerHTML='<div class="analytics-panel"><div class="analytics-head"><h2>Desempenho do canal</h2><label>Período <select id="analyticsDays"><option value="7" '+(analyticsDays===7?'selected':'')+'>Últimos 7 dias</option><option value="28" '+(analyticsDays===28?'selected':'')+'>Últimos 28 dias</option></select></label></div><div id="analyticsData" role="status">Carregando métricas…</div></div>';
 $('#analyticsDays').onchange=e=>{analyticsDays=Number(e.target.value);loadCreatorAnalytics()};
 try{
  const a=await api('/studio/analytics?days='+analyticsDays);
  if(seq!==analyticsSequence||!slot.isConnected||page!=='studio')return;
  const max=Math.max(1,...a.daily.map(x=>x.views||0));
  const dateLabel=d=>d.slice(8,10)+'/'+d.slice(5,7);
  const chart=a.daily.map(x=>'<div class="analytics-bar'+(x.views===null?' untracked':'')+'" title="'+dateLabel(x.date)+': '+(x.views===null?'sem coleta':formatMetric(x.views)+' visualizações')+'"><span style="height:'+Math.max(x.views===null?4:0,100*(x.views||0)/max)+'%"></span></div>').join('');
  const table=a.videos.length?'<div class="analytics-table"><table><thead><tr><th>Vídeo</th><th>No período</th><th>Total</th><th>Curtidas</th><th>Comentários</th></tr></thead><tbody>'+a.videos.map(v=>'<tr><td>'+esc(v.title)+'</td><td>'+formatMetric(v.period_views)+'</td><td>'+formatMetric(v.views)+'</td><td>'+formatMetric(v.likes)+'</td><td>'+formatMetric(v.comments)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="notice">Publique um vídeo para começar a acompanhar seu desempenho.</p>';
  $('#analyticsData').innerHTML='<div class="analytics-kpis"><div><span>Visualizações no período</span><b>'+formatMetric(a.period_views)+'</b></div><div><span>Seguidores atuais</span><b>'+formatMetric(a.totals.followers)+'</b></div><div><span>Comentários acumulados</span><b>'+formatMetric(a.totals.comments)+'</b></div><div><span>Retenção média estimada</span><b>'+(a.retention?Math.round(100*a.retention.avg_completion)+'%':'—')+'</b><small>'+(a.retention?Math.round(a.retention.avg_seconds)+' s assistidos · '+formatMetric(a.retention.samples)+' pares de conta/vídeo':'Amostra insuficiente')+'</small></div></div><div class="analytics-trend"><div><h3>Visualizações por dia</h3><span class="notice">Contagem desde '+a.tracking_since.split('-').reverse().join('/')+' · UTC</span></div><div class="analytics-chart" aria-label="Gráfico de visualizações diárias">'+chart+'</div><div class="analytics-axis"><span>'+dateLabel(a.start)+'</span><span>'+dateLabel(a.end)+'</span></div><details><summary>Ver valores diários</summary><div class="analytics-daylist">'+a.daily.map(x=>'<div><span>'+dateLabel(x.date)+'</span><b>'+(x.views===null?'Sem coleta':formatMetric(x.views))+'</b></div>').join('')+'</div></details></div><h3>Desempenho por vídeo</h3>'+table+'<p class="notice analytics-note">O total acumulado inclui visualizações anteriores. A retenção considera o maior progresso de contas que ativaram a personalização, exclui o próprio criador e só aparece com pelo menos cinco contas distintas; não representa todas as reproduções.</p>';
 }catch(e){if(seq===analyticsSequence&&slot.isConnected)$('#analyticsData').innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" id="analyticsRetry">Tentar novamente</button>';const retry=$('#analyticsRetry');if(retry)retry.onclick=loadCreatorAnalytics;}
}
function installHelp(){
 if(document.querySelector('#installDialog')){const d=$('#installDialog');if(!d.open)d.showModal();return;}
 const d=document.createElement('dialog');d.id='installDialog';d.innerHTML='<div class="dtop"><div><h2>Instalar Vértice</h2><p class="notice">Acesse o aplicativo direto pela tela inicial.</p></div><button aria-label="Fechar" data-close="installDialog">'+icon('x')+'</button></div><div class="install-help"><h3>Android</h3><p>No Chrome, abra o menu e selecione “Instalar app” ou “Adicionar à tela inicial”.</p><h3>iPhone e iPad</h3><p>No Safari, toque em Compartilhar e selecione “Adicionar à Tela de Início”.</p><h3>Computador</h3><p>No Chrome ou Edge, procure a opção de instalar aplicativo no menu do navegador.</p><p class="notice">O aplicativo precisa de internet e mantém o login atual do site.</p></div>';document.body.append(d);d.showModal();
}
function startAppShell(){
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
 window.addEventListener('appinstalled',()=>{installPrompt=null;toast('Vértice instalado!');document.querySelectorAll('[data-install]').forEach(b=>b.classList.add('hidden'))});
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)document.querySelectorAll('[data-install]').forEach(b=>b.classList.add('hidden'));
 document.addEventListener('click',async e=>{if(!e.target.closest('[data-install]'))return;e.preventDefault();if(installPrompt){const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();await prompt.userChoice;}catch{installHelp()}}else installHelp()});
}

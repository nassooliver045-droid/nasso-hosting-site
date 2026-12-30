let v10CommunitySeq=0,v10AchievementSeq=0,communityVideos=[];
function v40CommunityGoals(c){
 const goals=[{label:'Vídeos no desafio',n:c.video_count,target:5},{label:'Criadores participantes',n:c.creator_count,target:3}];
 return '<div class="v42-goal"><h3>Meta coletiva da semana</h3>'+goals.map(g=>'<div><strong>'+esc(g.label)+'</strong> · '+formatMetric(g.n)+' / '+g.target+'<progress aria-label="'+esc(g.label)+'" value="'+Math.min(g.target,Number(g.n)||0)+'" max="'+g.target+'"></progress></div>').join('')+'<small>Contagem da seleção visível a você. Metas simbólicas, sem prêmio.</small></div>';
}
function v10Date(day){return day?day.split('-').reverse().join('/'):'';}
function v10CommunityLink(){return '<section class="v10-community-link"><div><h2>Comunidade YourClips</h2><p>Conheça os destaques da semana e participe do desafio atual.</p></div><button class="primary" data-page="community">Ver comunidade</button></section>';}
async function loadV10Community(){
 const slot=$('#v10Community');if(!slot)return;
 const seq=++v10CommunitySeq;slot.innerHTML='<p class="notice" role="status">Carregando comunidade…</p>';
 try{
  const data=await api('/v10/community');if(seq!==v10CommunitySeq||!slot.isConnected||page!=='community')return;
  const {week,challenge:c,ranking}=data;communityVideos=c.videos||[];
  const period=v10Date(week.startDay)+' – '+v10Date(week.endDay);
  const cards=communityVideos.length?'<div class="shorts first-phase">'+communityVideos.map(shortTile).join('')+'</div>':'<p class="notice">Ainda não há vídeos elegíveis no desafio desta semana. Seja o primeiro a participar.</p>';
  slot.innerHTML='<section class="v10-challenge"><div><span class="v10-label">DESAFIO DA SEMANA · '+period+'</span><h2>'+esc(c.title)+'</h2><p>'+esc(c.body)+'</p><span class="v10-tag">#'+esc(c.tag)+'</span><div class="v10-counts"><div><b>'+formatMetric(c.video_count)+'</b><small>Vídeos na seleção</small></div><div><b>'+formatMetric(c.creator_count)+'</b><small>Criadores na seleção</small></div><div><b>'+formatMetric(c.own_count)+(c.own_limited?'+':'')+'</b><small>Seus vídeos elegíveis</small></div></div>'+v40CommunityGoals(c)+'<p class="notice">Publique um vídeo curto com a hashtag durante esta semana (UTC). A participação não concede prêmio ou pagamento.'+(c.limited?' Seleção limitada aos 200 candidatos mais recentes.':'')+'</p></div><button class="primary" data-challenge="'+esc(c.tag)+'">Participar do desafio</button></section><section class="v10-section"><div class="sechead"><h2>Vídeos do desafio</h2><small>Até 60 mais recentes</small></div>'+cards+'</section><section class="v10-section"><div class="sechead"><h2>Ranking semanal de criadores</h2><button class="ghost" data-v10-refresh>Atualizar</button></div><p class="notice">'+period+' · UTC. Até 20 criadores visíveis para você, por visualizações registradas nos vídeos atualmente publicados. Mínimo de 3 visualizações; não são pessoas únicas, nem classificação definitiva ou premiação.'+(week.startDay<week.trackingStart?' Coleta disponível desde '+v10Date(week.trackingStart)+'.':'')+'</p>'+(ranking.length?'<div class="v10-ranking">'+ranking.map(r=>'<button class="v10-rank-row" data-creator="'+esc(r.handle)+'"><span class="v10-rank-num">'+r.rank+'</span>'+avatarV7(r,'miniavatar')+'<span class="v10-rank-name"><strong>'+esc(r.display_name)+'</strong><small>@'+esc(r.handle)+'</small></span><span class="v10-rank-metric"><b>'+formatMetric(r.views)+'</b><small>visualizações</small></span></button>').join('')+'</div>':'<p class="notice">O ranking será exibido quando houver atividade suficiente.</p>')+'</section>';
  loadVisiblePreviews();
 }catch(e){if(seq===v10CommunitySeq&&slot.isConnected)slot.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v10-refresh>Tentar novamente</button>';}
}
function v26LevelPanel(level){if(!level)return '';return '<section class="v26-level"><div class="v26-level-icon" aria-hidden="true">'+icon('bar')+'</div><div><h3>'+esc(level.active?'Nível '+level.number+' · '+level.name:level.name)+'</h3><p>'+esc(level.active?(level.next?'Faltam '+level.next.remaining+' conquista(s) para '+level.next.name+'.':'Todos os níveis disponíveis foram atingidos.'):'Crie ou regularize seu perfil para acompanhar os níveis.')+'</p><progress aria-label="Conquistas atingidas" value="'+level.completed+'" max="'+level.total+'"></progress><small>'+level.completed+' de '+level.total+' conquistas · privado, sem recompensa ou vantagem financeira.</small></div></section>';}
async function loadV10Achievements(){
 const slot=$('#v10Achievements');if(!slot)return;
 const seq=++v10AchievementSeq;slot.innerHTML='<p class="notice">Carregando conquistas…</p>';
 try{const a=await api('/v10/achievements');if(seq!==v10AchievementSeq||!slot.isConnected||page!=='studio')return;
 const done=a.items.filter(x=>x.unlocked).length;
 slot.innerHTML=v26LevelPanel(a.level)+'<div class="sechead"><h2>Minhas conquistas</h2><small>'+done+' de '+a.items.length+' atingidas</small></div><p class="notice">Marcos privados, calculados pelos dados atuais de vídeos publicados, visualizações e seguidores ativos. Podem mudar se os dados mudarem; não geram saldo ou recompensa.</p><div class="v10-achievements">'+a.items.map(x=>'<div class="v10-achievement '+(x.unlocked?'unlocked':'')+'"><span class="v10-medal" aria-hidden="true">'+(x.unlocked?'✓':icon('bar'))+'</span><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.description)+'</small><progress aria-label="'+esc(x.title)+'" value="'+Math.min(x.current,x.target)+'" max="'+x.target+'"></progress><small>'+formatMetric(x.current)+' / '+formatMetric(x.target)+' · '+(x.unlocked?'Atingida':'Em progresso')+'</small></div></div>').join('')+'</div>';
 }catch(e){if(seq===v10AchievementSeq&&slot.isConnected)slot.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v10-achievements>Tentar novamente</button>';}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-v10-refresh]'))loadV10Community();if(e.target.closest('[data-v10-achievements]'))loadV10Achievements();});
function v10ProgramRoadmap(p){
 const e=p.eligibility,r=p.readiness;
 const suggestions=[];
 if(!e.active)suggestions.push('Crie ou regularize seu perfil.');
 if(r.remaining.videos>0)suggestions.push('Publique mais '+formatMetric(r.remaining.videos)+' vídeo(s) curto(s) original(is).');
 if(r.remaining.followers>0)suggestions.push('Conquiste mais '+formatMetric(r.remaining.followers)+' seguidor(es) ativo(s).');
 if(r.remaining.views28>0)suggestions.push('Faltam '+formatMetric(r.remaining.views28)+' visualizações registradas no período de 28 dias.');
 if(!suggestions.length)suggestions.push(r.review_status==='approved_pilot'?'Você está aprovado para o piloto sem pagamentos.':r.review_status==='pending'?'Acompanhe a revisão manual.':'Consulte a situação da sua pré-inscrição.');
 return '<section class="v10-section v10-roadmap"><div class="sechead"><h3>Seu próximo passo</h3><span class="v10-label">'+r.criteria_met+'/'+r.criteria_total+' critérios</span></div><ul>'+suggestions.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div class="row"><button class="ghost" data-page="studio">Ver conquistas e metas</button><button class="ghost" data-page="community">Desafios da comunidade</button></div><p class="notice">Receita e pagamentos ainda indisponíveis. Nenhuma visualização tem valor monetário definido.</p></section>';
}

async function loadV33Opportunities(){
 const el=$('#v33Opportunities');if(!el)return;
 try{const d=await api('/v33/opportunities');if(!el.isConnected||page!=='studio')return;
 el.innerHTML='<div class="sechead"><h2>Oportunidades de criação</h2><button class="ghost" data-page="community">Comunidade</button></div><p class="notice">'+esc(d.scope)+'</p><div class="v33-ideas">'+d.topics.map(t=>'<article><strong>'+esc(t.category)+'</strong><small>'+formatMetric(t.count)+' vídeo(s) na janela</small><button class="ghost" data-v33-category="'+esc(t.category)+'">Criar sobre o assunto</button></article>').join('')+'</div><div class="v33-challenge"><div><strong>'+esc(d.challenge.title)+'</strong><p>'+esc(d.challenge.body)+' #'+esc(d.challenge.tag)+'</p></div><button class="primary" data-challenge="'+esc(d.challenge.tag)+'">Participar</button></div>';
 }catch(e){if(el.isConnected)el.innerHTML='<p class="notice">'+esc(e.message)+'</p><button class="ghost" data-v33-retry>Tentar novamente</button>';}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-v33-category],[data-v33-retry]');if(!b)return;if(b.hasAttribute('data-v33-retry'))return loadV33Opportunities();const category=b.dataset.v33Category;if(!cats.includes(category))return;document.querySelector('#upload').click();if($('#uploadDialog').open)$('#category').value=category;});

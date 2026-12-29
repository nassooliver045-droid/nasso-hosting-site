// One two-option poll per published short. No public voter identities.
function v38PollInput(data){
 if(!data||typeof data.question!=='string'||!Array.isArray(data.options)||data.options.length!==2||data.options.some(x=>typeof x!=='string'))return null;
 const question=data.question.trim(),options=data.options.map(x=>x.trim());
 if(question.length<3||question.length>140||options.some(x=>!x||x.length>60)||options[0].normalize('NFKC').toLowerCase()===options[1].normalize('NFKC').toLowerCase())return null;
 return {question,options};
}
async function v38Poll(req,env,user,id,video){
 const method=req.method,owner=video.owner===user.id;
 if(!['GET','POST','PUT','PATCH','DELETE'].includes(method))return j({error:'Método indisponível.'},405);
 if(method!=='GET'){
  if((await profileOf(env,user.id))?.status!=='active')return j({error:'Crie um perfil ativo.'},403);
  if(!await rateAllow(env,user.id,'poll',20,60))return rateDenied();
  if(method!=='POST'&&!owner)return j({error:'Apenas o criador pode editar a enquete.'},403);
 }
 if(method==='PUT'){
  const input=v38PollInput(await req.json().catch(()=>null));if(!input)return j({error:'Informe uma pergunta e duas opções diferentes.'},400);
  const r=await env.DB.prepare("INSERT INTO video_polls(video_id,question,option_a,option_b,created_at) SELECT v.id,?,?,?,? FROM videos v JOIN profiles p ON p.user_id=v.owner WHERE v.id=? AND v.owner=? AND v.moderation_status='published' AND v.format='short' AND p.status='active' ON CONFLICT(video_id) DO NOTHING").bind(input.question,...input.options,Date.now(),id,user.id).run();
  if(!Number(r.meta?.changes??r.changes??0))return j({error:'Já existe uma enquete ou o vídeo não está disponível.'},409);
 }else if(method==='PATCH'){
  const r=await env.DB.prepare('UPDATE video_polls SET closed_at=? WHERE video_id=? AND closed_at IS NULL AND EXISTS(SELECT 1 FROM videos v WHERE v.id=video_polls.video_id AND v.owner=?)').bind(Date.now(),id,user.id).run();
  if(!Number(r.meta?.changes??r.changes??0))return j({error:'Enquete indisponível ou encerrada.'},409);
 }else if(method==='DELETE'){
  await env.DB.prepare('DELETE FROM video_polls WHERE video_id=? AND EXISTS(SELECT 1 FROM videos v WHERE v.id=video_polls.video_id AND v.owner=?)').bind(id,user.id).run();return j({poll:null,owner});
 }else if(method==='POST'){
  const data=await req.json().catch(()=>null);if(![0,1].includes(data?.choice)||owner)return j({error:'Voto inválido.'},400);
  // Row lock versus closing/deleting, and unique PK prevents duplicate votes.
  const r=await env.DB.prepare("INSERT INTO video_poll_votes(video_id,user_id,choice,updated_at) SELECT q.video_id,?,?,? FROM video_polls q JOIN videos v ON v.id=q.video_id JOIN profiles p ON p.user_id=v.owner JOIN profiles vp ON vp.user_id=? WHERE q.video_id=? AND q.closed_at IS NULL AND v.owner<>? AND v.moderation_status='published' AND v.format='short' AND p.status='active' AND vp.status='active' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=v.owner) OR (b.blocker_id=v.owner AND b.blocked_id=?)) FOR SHARE OF q ON CONFLICT(video_id,user_id) DO UPDATE SET choice=excluded.choice,updated_at=excluded.updated_at").bind(user.id,data.choice,Date.now(),user.id,id,user.id,user.id,user.id).run();
  if(!Number(r.meta?.changes??r.changes??0))return j({error:'Enquete encerrada ou indisponível.'},409);
 }
 const q=await env.DB.prepare("SELECT q.question,q.option_a,q.option_b,q.closed_at,(SELECT choice FROM video_poll_votes WHERE video_id=q.video_id AND user_id=?) AS mine,COUNT(w.user_id) FILTER(WHERE w.choice=0 AND vp.status='active') AS a,COUNT(w.user_id) FILTER(WHERE w.choice=1 AND vp.status='active') AS b FROM video_polls q JOIN videos v ON v.id=q.video_id JOIN profiles p ON p.user_id=v.owner LEFT JOIN video_poll_votes w ON w.video_id=q.video_id LEFT JOIN profiles vp ON vp.user_id=w.user_id WHERE q.video_id=? AND v.moderation_status='published' AND v.format='short' AND p.status='active' GROUP BY q.video_id").bind(user.id,id).first();
 if(!q)return j({poll:null,owner});
 // Hide totals before voting or closing (owner may see live counts).
 const reveal=owner||q.mine!==null||q.closed_at!==null;
 return j({owner,poll:{question:q.question,options:[q.option_a,q.option_b],closed:q.closed_at!==null,mine:q.mine===null?null:Number(q.mine),counts:reveal?[Number(q.a),Number(q.b)]:null}});
}
async function v42CommentFingerprint(body){
 const canonical=body.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim();
 if(!canonical)return null;
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}

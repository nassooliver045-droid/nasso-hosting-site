const privacySections={
 polls:"SELECT q.video_id,q.question,q.option_a,q.option_b,q.created_at,q.closed_at FROM video_polls q JOIN videos v ON v.id=q.video_id WHERE v.owner=? ORDER BY q.created_at",
 poll_votes:"SELECT video_id,choice,updated_at FROM video_poll_votes WHERE user_id=? ORDER BY updated_at",
 public_samples:"SELECT s.video_id,s.created_at FROM public_video_samples s JOIN videos v ON v.id=s.video_id WHERE v.owner=? ORDER BY s.created_at",
 invite_code:"SELECT code,created_at FROM creator_invite_codes WHERE user_id=?",
 invite_received:"SELECT code,registered_at,verified_at FROM creator_invite_attributions WHERE user_id=?",
 beta_presence_daily:'SELECT day AS utc_epoch_day FROM beta_presence_daily WHERE user_id=? ORDER BY day',
 beta_account_access:'SELECT first_seen,last_seen FROM beta_account_access WHERE user_id=?',
 founder_membership:'SELECT joined_at FROM founder_members WHERE user_id=?',
 saved_collections:'SELECT id,title,created_at FROM saved_collections WHERE owner=? ORDER BY created_at',
 saved_collection_items:'SELECT collection_id,video_id,created_at FROM saved_collection_items WHERE owner=? ORDER BY created_at',
 upload_receipts:'SELECT request_id,video_id,created_at FROM upload_receipts WHERE owner=? ORDER BY created_at',
 upload_draft:'SELECT title,description,category,updated_at FROM upload_drafts WHERE owner=?',
 video_covers:'SELECT c.video_id,c.jpeg_base64,c.updated_at FROM video_covers c JOIN videos v ON v.id=c.video_id WHERE v.owner=? ORDER BY c.updated_at',
 avatar:'SELECT jpeg_base64,updated_at FROM profile_avatars WHERE user_id=?',
 playlists:'SELECT id,title,created_at FROM creator_playlists WHERE owner=? ORDER BY created_at',
 playlist_items:'SELECT i.playlist_id,i.video_id,i.created_at FROM playlist_items i JOIN creator_playlists p ON p.id=i.playlist_id WHERE p.owner=? ORDER BY i.created_at',
 reposts:'SELECT video_id,created_at FROM video_reposts WHERE user_id=? ORDER BY created_at',
 captions:'SELECT c.video_id,c.vtt,c.updated_at FROM video_captions c JOIN videos v ON v.id=c.video_id WHERE v.owner=? ORDER BY c.updated_at',
 mp_sandbox:"SELECT id,amount_cents,provider_id,provider_status,paid_test_cents,created_at,checked_at FROM mp_sandbox_orders WHERE owner_id=? ORDER BY created_at,id",
 finance_lab:"SELECT id,method,input_cents,payment_result,creator_cents,platform_cents,withdrawal_status,created_at,requested_at,reviewed_at,review_note FROM finance_lab_scenarios WHERE user_id=? ORDER BY created_at,id",
 ads_campaigns:"SELECT id,title,summary,details,category,budget_cents,status,review_note,created_at,updated_at FROM ads_campaigns WHERE owner_id=? ORDER BY created_at,id",
 ads_events:"SELECT campaign_id,day,event FROM ads_events WHERE user_id=? ORDER BY day,campaign_id,event",
 profile:'SELECT handle,display_name,bio,interests,personalized,dm_policy,created_at,status FROM profiles WHERE user_id=?',
 videos:'SELECT id,title,description,category,format,mime,bytes,created_at,views,moderation_status,scheduled_at,reply_comment_id,pin_slot,comments_open,pinned_comment_id,duration_seconds FROM videos WHERE owner=? ORDER BY created_at,id',
 comments:'SELECT id,video_id,parent_id,body,created_at,moderation_status FROM comments WHERE user_id=? ORDER BY created_at,id',
 push:'SELECT updated_at FROM push_installations WHERE user_id=? ORDER BY updated_at',
 saved:'SELECT video_id,saved_at FROM saved_videos WHERE user_id=? ORDER BY saved_at,video_id',
 likes:'SELECT video_id FROM likes WHERE user_id=? ORDER BY video_id',
 following:'SELECT p.handle FROM follows f JOIN profiles p ON p.user_id=f.creator_id WHERE f.user_id=? ORDER BY p.handle',
 history:'SELECT video_id,watched_seconds,completion,dismissed,updated_at FROM watch_history WHERE user_id=? ORDER BY updated_at,video_id',
 messages:'SELECT m.id,CASE WHEN m.sender_id=? THEN 1 ELSE 0 END AS sent,m.body,m.created_at,m.read_at FROM direct_messages m WHERE m.sender_id=? OR m.recipient_id=? ORDER BY created_at,id',
 blocks:'SELECT p.handle,b.created_at FROM user_blocks b JOIN profiles p ON p.user_id=b.blocked_id WHERE b.blocker_id=? ORDER BY created_at,p.handle',
 reports:'SELECT id,target_type,target_id,category,detail,status,created_at,reviewed_at,review_note FROM reports WHERE reporter_id=? ORDER BY created_at,id',
 beta_feedback:'SELECT category,body,status,created_at,updated_at FROM beta_feedback WHERE user_id=? ORDER BY created_at',
 beta_activity:'SELECT day FROM beta_active_daily WHERE user_id=? ORDER BY day',
 beta_first_feed:'SELECT first_seen FROM beta_first_feed WHERE user_id=?',
 creator_program:'SELECT status,acknowledged,created_at,updated_at,review_note,reviewed_at FROM creator_program_enrollments WHERE user_id=?',
 creator_program_reviews:'SELECT status,reason,created_at FROM creator_program_reviews WHERE user_id=? ORDER BY created_at',
 creator_goals:'SELECT days,views_target,followers_target,publications_target FROM creator_goals WHERE user_id=? ORDER BY days',
 creator_growth:'SELECT day,gained,lost FROM creator_follow_daily WHERE creator_id=? ORDER BY day',
 requests:'SELECT id,kind,status,created_at,updated_at FROM privacy_requests WHERE user_id=? ORDER BY created_at,id'
};
async function privacyApi(req,env,user,u){
 if(!user)return j({error:'Entre na sua conta.'},401);
 const p=u.pathname,m=req.method;
 if(p==='/api/account/export'&&m==='GET'){
  const section=u.searchParams.get('section')||'profile',offset=Number(u.searchParams.get('offset')||0);
  if(!Object.hasOwn(privacySections,section)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return j({error:'Parâmetros inválidos.'},400);
  const args=section==='messages'?[user.id,user.id,user.id]:[user.id];
  const rows=(await env.DB.prepare(privacySections[section]+' LIMIT 101 OFFSET ?').bind(...args,offset).all()).results;
  return j({section,items:rows.slice(0,100),next:rows.length>100?offset+100:null});
 }
 if(p==='/api/account/requests'&&m==='GET'){
  const rows=await env.DB.prepare('SELECT id,kind,status,created_at,updated_at FROM privacy_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 30').bind(user.id).all();return j({items:rows.results});
 }
 if(p==='/api/account/requests'&&m==='POST'){
  const body=await req.json();if(body.kind!=='deletion'||body.confirmation!=='EXCLUIR')return j({error:'Digite EXCLUIR para confirmar a solicitação.'},400);
  const now=Date.now(),id=crypto.randomUUID();
  try{await env.DB.prepare('INSERT INTO privacy_requests(id,user_id,kind,created_at,updated_at) VALUES(?,?,?,?,?)').bind(id,user.id,'deletion',now,now).run()}catch(e){if(String(e).includes('UNIQUE'))return j({error:'Você já tem uma solicitação em andamento.'},409);throw e}
  return j({id,status:'pending'},201);
 }
 const cancel=p.match(/^\/api\/account\/requests\/([a-f0-9-]+)$/);
 if(cancel&&m==='DELETE'){const r=await env.DB.prepare("UPDATE privacy_requests SET status='canceled',updated_at=? WHERE id=? AND user_id=? AND status='pending'").bind(Date.now(),cancel[1],user.id).run();return Number(r.meta?.changes??r.changes??0)>0?j({ok:true}):j({error:'Solicitação não encontrada ou já em análise.'},404);}
 return j({error:'Rota não encontrada.'},404);
}
async function privacyAdmin(req,env,user,u){
 if(!isAdmin(req,env,user))return j({error:'Acesso restrito.'},403);
 if(u.pathname==='/api/admin/privacy'&&req.method==='GET'){
  const offset=Math.max(0,Math.min(100000,parseInt(u.searchParams.get('offset'))||0));
  const rows=await env.DB.prepare("SELECT r.id,r.kind,r.status,r.created_at,r.updated_at,p.handle,p.display_name FROM privacy_requests r LEFT JOIN profiles p ON p.user_id=r.user_id ORDER BY CASE WHEN r.status='pending' THEN 0 WHEN r.status='reviewing' THEN 1 ELSE 2 END,r.created_at DESC LIMIT 51 OFFSET ?").bind(offset).all();
  return j({items:rows.results.slice(0,50),next:rows.results.length>50?offset+50:null});
 }
 const match=u.pathname.match(/^\/api\/admin\/privacy\/([a-f0-9-]+)$/);
 if(match&&req.method==='PUT'){
  const result=await env.DB.prepare("UPDATE privacy_requests SET status='reviewing',updated_at=? WHERE id=? AND status='pending'").bind(Date.now(),match[1]).run();
  return Number(result.meta?.changes??result.changes??0)>0?j({ok:true}):j({error:'Solicitação não encontrada ou já em análise.'},404);
 }
 return j({error:'Rota não encontrada.'},404);
}

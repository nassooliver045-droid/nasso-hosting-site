// Voluntary, private membership, distinct from paid Creator Program.
async function v15Founder(req,env,user){
 if(!user?.id)return j({error:'Entre na sua conta.'},401);
 const profile=await profileOf(env,user.id),eligible=profile?.status==='active';
 const state=async()=>{const row=await env.DB.prepare('SELECT joined_at FROM founder_members WHERE user_id=?').bind(user.id).first();return {joined:!!row,joined_at:row?.joined_at??null,eligible};};
 if(req.method==='GET')return j(await state());
 if(!['PUT','DELETE'].includes(req.method))return j({error:'Método indisponível.'},405);
 if(!await rateAllow(env,user.id,'founder',8,60))return rateDenied();
 if(req.method==='DELETE'){await env.DB.prepare('DELETE FROM founder_members WHERE user_id=?').bind(user.id).run();return j(await state());}
 if(!eligible)return j({error:'Crie um perfil ativo para participar.'},403);
 let body;try{body=await req.json()}catch{return j({error:'Confirme sua participação.'},400)}
 if(body?.join!==true||body?.acknowledge!==true)return j({error:'Confirme que deseja participar sem promessa de pagamento.'},400);
 await env.DB.prepare('INSERT INTO founder_members(user_id,joined_at) SELECT user_id,? FROM profiles WHERE user_id=? AND status=\'active\' ON CONFLICT(user_id) DO NOTHING').bind(Date.now(),user.id).run();
 return j(await state());
}

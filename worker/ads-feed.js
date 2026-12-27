// Opt-in per page session, contextual only; normal feed and full-screen player are unaffected.
let adsFeedEnabled=false,adsFeedObserver=null,adsFeedTimer=null; 
async function mountAdsFeed(){
 adsFeedObserver?.disconnect();clearTimeout(adsFeedTimer);
 if(page!=='home'||!profile||profile.status!=='active'||query)return;
 const root=$('#content'),grid=root.querySelector('.shorts.first-phase');
 if(!grid||!videos.length||grid.children.length<2)return;
 const control=document.createElement('button');control.className='ghost';control.textContent=adsFeedEnabled?'Desativar anúncios de teste':'Experimentar anúncios de teste';
 grid.before(control);control.onclick=()=>{adsFeedEnabled=!adsFeedEnabled;render()};
 if(!adsFeedEnabled)return;
 const selected=category;
 try{
  const {item}=await api('/ads/placement?category='+encodeURIComponent(selected));
  if(!item||!grid.isConnected||!adsFeedEnabled)return;
  const ad=document.createElement('article');
  ad.style.cssText='border:1px solid #738944;border-radius:14px;padding:16px;background:#222b1e;min-height:220px;display:flex;flex-direction:column;gap:12px;overflow-wrap:anywhere';
  ad.innerHTML='<small style="color:#c8f85e">Publicidade de teste · sem cobrança</small><strong>'+esc(item.title)+'</strong><p>'+esc(item.summary)+'</p><button class="primary" disabled>Ver detalhes</button><p hidden>'+esc(item.details)+'</p>';
  grid.children[0].after(ad);
  const button=ad.querySelector('button'),detail=ad.lastElementChild;
  const event=kind=>api('/ads/'+item.id+'/event',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({event:kind,category:selected})});
  const observer=new IntersectionObserver(entries=>{clearTimeout(adsFeedTimer);if(entries[0].intersectionRatio>=.5&&!document.hidden)adsFeedTimer=setTimeout(async()=>{if(!ad.isConnected||document.hidden)return;try{await event('impression');button.disabled=false;observer.disconnect()}catch{}},1000)},{threshold:.5});
  adsFeedObserver=observer;observer.observe(ad);
  button.onclick=async()=>{button.disabled=true;try{await event('click');detail.hidden=false;button.hidden=true}catch(e){toast(e.message);button.disabled=false}};
 }catch{}
}

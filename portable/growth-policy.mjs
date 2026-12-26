const sources=new Set(['discord','youtube','tiktok','instagram','whatsapp','direct','other']);
export function landingSource(url,referrer){
 const tag=new URL(url).searchParams.get('src')?.toLowerCase();
 if(sources.has(tag))return tag;
 try{const host=new URL(referrer).hostname.toLowerCase();for(const [src,domains] of Object.entries({discord:['discord.com','discordapp.com','discord.gg'],youtube:['youtube.com','youtu.be'],tiktok:['tiktok.com'],instagram:['instagram.com'],whatsapp:['whatsapp.com','wa.me']}))if(domains.some(d=>host===d||host.endsWith('.'+d)))return src;return 'other';}catch{return 'direct';}
}
export const utcDay=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export const FEEDBACK_CATEGORIES=['bug','idea','experience'];
export function feedbackInput(category,body){const text=String(body??'').trim();return FEEDBACK_CATEGORIES.includes(category)&&text.length>=10&&text.length<=1000?{category,body:text}:null;}

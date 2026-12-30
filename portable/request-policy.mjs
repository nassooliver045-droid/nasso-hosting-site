// Browser-controlled Fetch Metadata provides an additional check for older same-origin forms.
export const MAX_UPLOAD=40*1024*1024;
export const PUBLIC_ASSETS=new Set(['/manifest.webmanifest','/yourclips.webmanifest','/yourclips-icon-v51-192.png','/yourclips-icon-v51-512.png','/yourclips-icon-192.png','/yourclips-icon-512.png','/favicon.ico','/icon-192.png','/icon-512.png','/sw.js','/illustrations.jpg']);
export const LEGAL=new Set(['/termos','/privacidade','/comunidade']);
export function trustedMutation(headers,origin){
 const source=headers.get('origin'),site=headers.get('sec-fetch-site'),referer=headers.get('referer');
 let refererOK=false;try{refererOK=!!referer&&new URL(referer).origin===origin}catch{}
 const sourceOK=source===origin || ((!source||source==='null')&&site==='same-origin'&&(!referer||refererOK));
 return sourceOK&&(!site||site==='same-origin'||site==='none');
}
export function requestLimit(path){return path==='/api/upload'?MAX_UPLOAD:(path.startsWith('/auth/')||path==='/convite'||path==='/admin/invites'||path==='/feedback'||path==='/admin/acquisition')?16*1024:128*1024}

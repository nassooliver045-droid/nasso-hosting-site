// Per-process concurrency limits, not user quotas. No stored history/identifiers.
export function capacityGate(limit,perAccount){
 let active=0,peak=0,rejected=0;const accounts=new Map();
 return {
  enter(account){const key=String(account),n=accounts.get(key)||0;
   if(active>=limit||n>=perAccount){rejected++;return null;}
   active++;peak=Math.max(peak,active);accounts.set(key,n+1);
   let released=false;return ()=>{if(released)return;released=true;active--;const count=accounts.get(key)-1;if(count)accounts.set(key,count);else accounts.delete(key);};
  },
  snapshot(){return {active,peak,rejected,limit,perAccount}}
 };
}
export function coalescePending(max=64){
 const pending=new Map();
 return (key,fn)=>{
  if(!key)return Promise.resolve().then(fn);
  if(pending.has(key))return pending.get(key);
  if(pending.size>=max)return Promise.resolve().then(fn);
  const task=Promise.resolve().then(fn).finally(()=>{if(pending.get(key)===task)pending.delete(key)});
  pending.set(key,task);return task;
 };
}
// Pre-allocate a known, bounded request body rather than concatenating chunks.
export async function readLimitedBody(stream,limit,expected=null){
 if(!Number.isSafeInteger(limit)||limit<0||expected!==null&&(!Number.isSafeInteger(expected)||expected<0||expected>limit))throw Object.assign(Error('Tamanho da solicitação inválido.'),{status:413});
 const chunks=[];let n=0;
 const buffer=expected===null?null:Buffer.allocUnsafe(expected);
 for await(const raw of stream){const c=Buffer.isBuffer(raw)?raw:Buffer.from(raw);if(n+c.length>limit||buffer&&n+c.length>expected)throw Object.assign(Error('Solicitação grande demais ou tamanho inválido.'),{status:413});if(buffer)c.copy(buffer,n);else chunks.push(c);n+=c.length;}
 if(buffer&&n!==expected)throw Object.assign(Error('Tamanho do arquivo inválido.'),{status:400});
 return buffer||Buffer.concat(chunks,n);
}

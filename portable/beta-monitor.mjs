// Aggregate process counters only. No IPs, user identifiers, cookies or request bodies.
export function createBetaMonitor({clock=Date.now,groupLimit=null,invited=0}={}){
 const startedAt=clock();let requests=0,errors=0,feedLoads=0,blocked=0,uploadSuccess=0,latencyTotal=0;
 return {
  record({path,method,status,elapsed}){
   if(!path.startsWith('/api/')||path.startsWith('/api/admin/')||path.startsWith('/api/media/'))return;
   requests++;latencyTotal+=Math.max(0,Number(elapsed)||0);
   if(status>=500)errors++;
   if(status===429)blocked++;
   if(path==='/api/videos'&&method==='GET'&&status===200)feedLoads++;
   if(path==='/api/upload'&&method==='PUT'&&status>=200&&status<300)uploadSuccess++;
  },
  snapshot(){return {startedAt,requests,errors,feedLoads,blocked,uploadSuccess,averageMs:requests?Math.round(latencyTotal/requests):null,invited,groupLimit}}
 };
}

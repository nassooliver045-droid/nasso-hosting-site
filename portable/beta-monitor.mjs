// Aggregate process counters only. No IPs, user identifiers, cookies or request bodies.
const BUCKET_MS=[100,250,500,1000,2000,5000,10000,30000,60000,180000];
const groupOf=path=>path==='/api/videos'?'feed':path==='/api/search'?'search':path==='/api/upload'?'uploads':/^\/api\/videos\/[a-f0-9-]+\/media$/.test(path)?'media':'other';
const fresh=()=>({completed:0,errors:0,limited:0,interrupted:0,totalMs:0,histogram:Array(BUCKET_MS.length+1).fill(0)});
function p95(g){if(!g.completed)return null;const target=Math.ceil(g.completed*.95);let count=0;for(let i=0;i<g.histogram.length;i++){count+=g.histogram[i];if(count>=target)return i<BUCKET_MS.length?BUCKET_MS[i]:'>180000';}return null;}
export function createBetaMonitor({clock=Date.now,groupLimit=null,invited=0}={}){
 const startedAt=clock();let requests=0,errors=0,feedLoads=0,blocked=0,uploadSuccess=0,latencyTotal=0;
 const groups=Object.fromEntries(['feed','search','uploads','media','other'].map(k=>[k,fresh()]));
 const included=path=>typeof path==='string'&&path.startsWith('/api/')&&!path.startsWith('/api/admin/')&&!path.startsWith('/api/media/');
 return {
  record({path,method,status,elapsed}){
   if(!included(path))return;
   const ms=Math.max(0,Number(elapsed)||0),g=groups[groupOf(path)];
   requests++;latencyTotal+=ms;g.completed++;g.totalMs+=ms;const bucket=BUCKET_MS.findIndex(x=>ms<=x);g.histogram[bucket<0?BUCKET_MS.length:bucket]++;
   if(status>=500){errors++;g.errors++;}
   if(status===429){blocked++;g.limited++;}
   if(path==='/api/videos'&&method==='GET'&&status===200)feedLoads++;
   if(path==='/api/upload'&&method==='PUT'&&status===201)uploadSuccess++;
  },
  interrupted({path}){if(included(path))groups[groupOf(path)].interrupted++;},
  snapshot(){return {startedAt,requests,errors,feedLoads,blocked,uploadSuccess,averageMs:requests?Math.round(latencyTotal/requests):null,invited,groupLimit}},
  performance(){return Object.fromEntries(Object.entries(groups).map(([key,g])=>[key,{completed:g.completed,errors:g.errors,limited:g.limited,interrupted:g.interrupted,averageMs:g.completed?Math.round(g.totalMs/g.completed):null,p95UpperMs:p95(g)}]));}
 };
}

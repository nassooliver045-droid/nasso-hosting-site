import assert from 'node:assert/strict';
import {createBetaMonitor} from './beta-monitor.mjs';
const m=createBetaMonitor({clock:()=>123,invited:2});
for(const input of [
 ['/api/videos','GET',200,20],['/api/upload','PUT',201,40],['/api/upload','PUT',429,10],['/api/videos','GET',500,30],['/api/admin/overview','GET',200,100],['/api/media/foo','GET',206,100],['/healthz','GET',200,10]
])m.record({path:input[0],method:input[1],status:input[2],elapsed:input[3]});
assert.deepEqual(m.snapshot(),{startedAt:123,requests:4,errors:1,feedLoads:1,blocked:1,uploadSuccess:1,averageMs:25,invited:2,groupLimit:null});
console.log('PASS: aggregate beta counters, exclusions, status and latency.');

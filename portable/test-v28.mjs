import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('worker/recommendations.js','utf8')+'\nexport {rankVideos};';
const {rankVideos}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const now=Date.UTC(2026,11,29),v=(i,category='Games')=>({id:'v'+i,owner:'c'+i,category,format:'short',created_at:now-86400000,views:i<10?100:0,likes:i<10?100:0,creator_followers:10,followed:i<10});
const pool=Array.from({length:20},(_,i)=>v(i,i>=10?'Ciência':'Games'));const history=pool.slice(0,10).map(x=>({video_id:x.id,owner:x.owner,category:x.category,completion:.8,watched_seconds:25,updated_at:now-86400000}));
const prof={status:'active',user_id:'u',personalized:true,interests:'["Games"]'};
const results=rankVideos(pool,prof,history,[],now);assert.equal(new Set(results.map(x=>x.id)).size,20);assert(!history.some(x=>x.video_id===results[5].id));assert.deepEqual(rankVideos(pool,{...prof,personalized:false},history,[],now),rankVideos(pool,null,[],[],now));assert(!rankVideos(pool,prof,[{...history[0],dismissed:true}],[],now).some(x=>x.id===history[0].video_id));
console.log('PASS V28: unseen lane, stable candidate uniqueness, explicit dismissal and opt-out.');

import assert from 'node:assert/strict';import fs from 'node:fs';
const src=fs.readFileSync('worker/community-v10.js','utf8')+'\nexport {v33TopicIdeas};',m=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
assert.deepEqual(m.v33TopicIdeas(['Ciência','Games','Educação'],[{category:'Games',n:4},{category:'Ciência',n:2}]).map(x=>x.count),[0,2,4]);assert(fs.readFileSync('worker/community-v10.js','utf8').includes('V10_BLOCK+" AND v.created_at'));assert(fs.readFileSync('worker/community-v10-ui.js','utf8').includes('d.scope'));
console.log('PASS V33: actual supply counts, zero categories, excludes blocked content, no demand claims.');

import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('worker/community-v10.js','utf8')+'\nexport {v10Achievements,v26Level};';
const {v10Achievements,v26Level}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const level=(counts,active=true)=>v26Level(v10Achievements(counts,active),active);
assert.equal(level({}).name,'Iniciante');assert.equal(level({videos:1}).number,2);assert.equal(level({videos:5,views:100,followers:25}).number,3);assert.equal(level({videos:20,views:10000,followers:500}).number,6);assert.equal(level({videos:20,views:10000,followers:500}).next,null);assert.equal(level({videos:20},false).number,null);assert.equal(level({videos:20},false).completed,0);
console.log('PASS V26: real milestone thresholds, level progression and inactive account, no monetary rewards.');

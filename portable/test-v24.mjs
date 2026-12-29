import assert from 'node:assert/strict';
import {createGrowthStore} from './growth-store.mjs';
let connections=0,inserts=0,cleanups=0,fail=false;
const pool={async connect(){connections++;return {async query(q){if(q.startsWith('INSERT')){inserts++;if(fail)throw Error('mock');await new Promise(r=>setTimeout(r,2));}},release(){}}},async query(q){if(q.startsWith('DELETE'))cleanups++;return {rows:[]}}};
const g=createGrowthStore(pool);await Promise.all(Array.from({length:10},()=>g.activity('a')));assert.equal(connections,1);assert.equal(inserts,2);await Promise.all([g.activity('b'),g.activity('c')]);assert.equal(connections,3);assert.equal(cleanups,1);await g.activity('a');assert.equal(connections,3);
fail=true;await assert.rejects(g.activity('d'));fail=false;await g.activity('d');assert.equal(connections,5);assert.equal(cleanups,1);
console.log('PASS V24: concurrent feed deduplication, daily cleanup once, cache, and retry after failure.');

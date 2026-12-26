import fs from 'node:fs';
import assert from 'node:assert/strict';
const {extractHashtags,hashtagIndex}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker/hashtags.js','utf8')+'\nexport {extractHashtags,hashtagIndex};').toString('base64'));
assert.deepEqual(extractHashtags('#Ciência #CIÊNCIA','Veja #curiosidades_2026! #CIÊNCIA #123'),['ciência','curiosidades_2026','123']);
assert.deepEqual(extractHashtags('abc#foo ##bar https://example.test/#url #___ #'+('a'.repeat(41)),'#válida'),['válida']);
assert.equal(extractHashtags(Array.from({length:15},(_,i)=>'#tag'+i).join(' '),'').length,12);
const index=hashtagIndex([{id:'a',format:'short',hashtags:['ciência','ciência','história']},{id:'b',format:'short',hashtags:['história']},{id:'c',format:'long',hashtags:['omit']},{id:'d',format:'short',hashtags:['novo']}],{items:[{id:'a',views7:7},{id:'b',views7:4},{id:'hidden',views7:90}]});
assert.deepEqual(index,[{tag:'história',videos:2,recentViews:11},{tag:'ciência',videos:1,recentViews:7},{tag:'novo',videos:1,recentViews:0}]);
console.log('PASS: Unicode, normalized duplicates, hashtag limits, no fabricated activity or hidden tags.');

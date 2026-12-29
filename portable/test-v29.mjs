import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('worker/creator-v7-ui.js','utf8'),part=src.slice(src.indexOf('function v29ShareOptions'),src.indexOf('function v29SharePanel'));
const options=new Function(part+';return v29ShareOptions')(),p={handle:'creator',display_name:'Criador <teste>',status:'active'},id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',v={id,owner:'mine',format:'short',moderation_status:'published',title:'Meu vídeo'};
const all=options([v,{...v,id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',moderation_status:'hidden'},{...v,id:'cccccccc-cccc-cccc-cccc-cccccccccccc',owner:'other'},{...v,id:'not-id'}],p,'mine','https://vertice.test');
assert.equal(all.length,2);assert.equal(all[0].url,'https://vertice.test/?creator=creator');assert.equal(all[1].url,'https://vertice.test/?v='+id);assert.equal(options([v],{...p,status:'suspended'},'mine','https://vertice.test').length,0);assert.equal(options([v],{...p,handle:'evil&x=y'},'mine','https://vertice.test').length,0);
console.log('PASS V29: only own published shorts and active profile, canonical share links, invalid destination exclusion.');

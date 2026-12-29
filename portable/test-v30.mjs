import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../dist/server/index.js';
const html=await(await worker.fetch(new Request('https://vertice.test/'),{})).text();
new Function(html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]);
for(const x of ['v30-hero','v30Notice','v29SharePanel','v26LevelPanel','v27Fit','v30-notice-button','data-page="notifications"'])assert(html.includes(x));
const css=fs.readFileSync('worker/visual-v3.css','utf8');assert(css.includes('prefers-reduced-motion'));assert(css.includes('@media(max-width:720px)'));assert(css.includes('grid-template-columns:minmax(0,1fr)'));
const features=JSON.parse(fs.readFileSync('worker/features.json','utf8'));assert.equal(features.shortsOnly,true);
console.log('PASS V30: bundled UI syntax, responsive layout markers, notification shortcut, all upgrades and short-video-only policy.');

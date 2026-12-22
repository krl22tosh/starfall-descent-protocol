'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('public/play.html','utf8');
const css=fs.readFileSync('public/play-ui.css','utf8');
test('browser and mobile player surfaces expose a document fullscreen control',()=>{
 assert.match(html,/id="appFullscreen"/);
 assert.match(html,/root\.requestFullscreen/);
 assert.match(html,/root\.webkitRequestFullscreen/);
 assert.match(html,/sf-fullscreen-fallback/);
 assert.match(html,/fullscreenchange/);
});
test('fullscreen fallback respects mobile safe areas and keeps map fullscreen separate',()=>{
 assert.match(css,/html\.sf-fullscreen-fallback/);
 assert.match(css,/safe-area-inset-top/);
 assert.match(html,/id="full"/);
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
test('browser TV has its own accessible document fullscreen control',()=>{
 const html=fs.readFileSync(path.join(root,'public/browsertv.html'),'utf8');
 const js=fs.readFileSync(path.join(root,'public/browser-tv-fullscreen.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'public/browser-tv.css'),'utf8');
 assert.match(html,/id="browserTvFullscreen"/);assert.match(html,/browser-tv-fullscreen\.js/);
 assert.match(js,/requestFullscreen/);assert.match(js,/exitFullscreen/);assert.match(js,/fullscreenchange/);assert.match(js,/sf-tv-fullscreen-fallback/);
 assert.match(css,/\.browser-tv-fullscreen/);assert.match(css,/html\.sf-tv-fullscreen-fallback/);
});
test('route and option guide documents public pages, APIs and galaxy generation controls',()=>{
 const guide=fs.readFileSync(path.join(root,'URL-AND-OPTIONS-GUIDE.md'),'utf8');
 for(const route of ['/play','/mobile','/tv','/browsertv','/gm','/api/join-qr','/api/universe','/api/admin/galaxy/new','systemDensity','uniqueFrequency','set_objective'])assert.ok(guide.includes(route),`missing ${route}`);
});

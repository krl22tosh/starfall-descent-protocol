'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
test('10.5 release metadata is consistent across server and native clients', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const phone = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const tv = fs.readFileSync(path.join(root, 'androidtv/app/build.gradle'), 'utf8');
  assert.equal(pkg.version, require('../package.json').version);
  assert.match(server, /version: RELEASE_VERSION/);
  assert.match(server, /app\.get\('\/tv'/);
  assert.match(phone, /versionName '12\.31\.1'/);
  assert.match(tv, /versionName '12\.31\.1'/);
});
test('shared WebGL renderer is wired into player and TV clients', () => {
  const renderer = fs.readFileSync(path.join(root, 'public/starfall3d.js'), 'utf8');
  const player = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
  const playJs = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  const tv = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const tvJs = fs.readFileSync(path.join(root, 'public/tv.js'), 'utf8');
  assert.match(renderer, /getContext\('webgl'/);
  assert.match(renderer, /webglcontextlost/);
  assert.match(renderer, /DETAIL: /);
  assert.match(player, /id="map3d"/);
  assert.match(player, /starfall3d\.js/);
  assert.match(playJs, /STARFALL_3D\.render/);
  assert.match(tv, /id="stage3d"/);
  assert.match(tv, /starfall3d\.js/);
  assert.match(tvJs, /STARFALL_3D\.render/);
});
test('Android WebView clients retain hardware acceleration for WebGL', () => {
  for (const f of ['android/app/src/main/AndroidManifest.xml','androidtv/app/src/main/AndroidManifest.xml']) {
    const manifest = fs.readFileSync(path.join(root, f), 'utf8');
    assert.match(manifest, /hardwareAccelerated="true"/);
  }
});
test('shared WebGL renderer initializes and builds a 3D frame with a mocked graphics context', () => {
  const vm = require('node:vm');
  const source = fs.readFileSync(path.join(root, 'public/starfall3d.js'), 'utf8');
  let draws = 0;
  const gl = {
    VERTEX_SHADER:1, FRAGMENT_SHADER:2, COMPILE_STATUS:3, LINK_STATUS:4, DEPTH_TEST:5, LEQUAL:6,
    BLEND:7, SRC_ALPHA:8, ONE_MINUS_SRC_ALPHA:9, COLOR_BUFFER_BIT:16, DEPTH_BUFFER_BIT:32,
    ARRAY_BUFFER:33, DYNAMIC_DRAW:34, FLOAT:35, TRIANGLES:36,
    createShader:()=>({}), shaderSource(){}, compileShader(){}, getShaderParameter:()=>true, getShaderInfoLog:()=>'',
    createProgram:()=>({}), attachShader(){}, linkProgram(){}, getProgramParameter:()=>true, getProgramInfoLog:()=>'', useProgram(){},
    createBuffer:()=>({}), getAttribLocation:(_,n)=>({aPos:0,aColor:1,aNormal:2}[n]), getUniformLocation:()=>({}),
    enable(){}, depthFunc(){}, blendFunc(){}, viewport(){}, clearColor(){}, clear(){}, uniform1f(){}, uniform2f(){}, bindBuffer(){}, bufferData(){},
    enableVertexAttribArray(){}, vertexAttribPointer(){}, drawArrays(){draws++;}
  };
  const labelContext = {setTransform(){},clearRect(){},fillText(){}};
  const mkCanvas = id => ({id,style:{},width:0,height:0,setAttribute(){},addEventListener(){},getContext:type=>type==='webgl'?gl:labelContext});
  const canvas=mkCanvas('map3d'), image=mkCanvas('map');
  const parent={appendChild(){},getBoundingClientRect:()=>({width:800,height:600})};
  const button={style:{},addEventListener(){},setAttribute(){}};
  const document={getElementById:id=>({map3d:canvas,map:image,mapwrap:parent}[id]||null),createElement:tag=>tag==='canvas'?mkCanvas('labels'):button};
  const context={window:{SFDeviceProfile:{detect:()=>({tier:'high',label:'SHIELD',defaults:{q:2,mode:'diorama',d3DprCap:2,spacefxDprCap:1.5,stageOpacity3d:'.62'}}),resolveMode:(m,t)=>m==='flat'||m==='2d'?'flat':m==='diorama'||m==='3d'?'diorama':(t==='high'?'diorama':'flat')}},document,localStorage:{getItem:()=>null,setItem(){}},devicePixelRatio:1,ResizeObserver:class{constructor(cb){this.cb=cb;}observe(){this.cb();}},addEventListener(){},performance:{now:()=>100},console,Math,Number,String,Set,parseInt,Float32Array};
  vm.runInNewContext(source,context);
  assert.equal(context.window.STARFALL_3D.init('map3d','map','mapwrap'),true);
  const state={vis:['0,0','1,0'],tiles:{'0,0':{t:'system',s:{k:'ocean',n:'Pelagia'}},'1,0':{t:'asteroid'}},players:[{id:'p1',color:0}],colonies:[{q:0,r:0,name:'New Dawn',ownerPid:'p1',buildings:['lab']}],fleets:[{q:1,r:0,owner:'terran',playerId:'p1',hp:10}],tradeRoutes:[{a:{q:0,r:0},b:{q:1,r:0},ownerPid:'p1',active:true}]};
  assert.equal(context.window.STARFALL_3D.render(state,(q,r)=>({x:350+q*60+r*30,y:280+r*50}),{tileSize:30,time:1}),true);
  assert.ok(draws>0,'WebGL draw call should be issued');
});

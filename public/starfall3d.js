/* STARFALL 12.29.0 — Civ VII Phase 1: 3D overlay reconciled with the
   visual plan (§5 fallback). 12.37.0 (Karl): DETAIL actually switches
   diorama/flat on phone, tablet and TV — device tier and adaptive
   quality only set the DEFAULT and the performance caps, they no
   longer veto an explicit tap. Shield still defaults to diorama;
   lean/browser/phone default to flat.
   The mesh rebuilds on state change only — never per frame (plan §4
   budget: zero per-frame JS geometry rebuild). Camera drift/zoom is a
   shader uniform (uScale/uShift) over the cached mesh. The duplicate
   labels canvas is gone (tv.js label manager owns labels), so the frame
   composites at most 3 fullscreen layers: backdrop + stage + overlay. */
(() => {
  'use strict';
  const ART = (typeof window !== 'undefined' && window.SFArt) || null;
  let savedMode=null;
  try { savedMode=localStorage.getItem('starfallDetailMode') || localStorage.getItem('starfallGraphicsMode'); } catch (_) {}
  const PROFILE = (() => { try { return window.SFDeviceProfile.detect(); } catch (_) { return null; } })();
  const TIER = PROFILE ? PROFILE.tier : (window.StarfallNative ? 'lean' : 'browser');
  const D3_DPR_CAP = PROFILE ? PROFILE.defaults.d3DprCap : 1.5;
  const STAGE_OPACITY_3D = PROFILE ? PROFILE.defaults.stageOpacity3d : '.42';
  // Stored choice wins; migrates pre-12.29 '3d'/'2d' values (resolveMode).
  let detail = window.SFDeviceProfile ? window.SFDeviceProfile.resolveMode(savedMode, TIER)
    : (savedMode === 'diorama' || savedMode === '3d' ? 'diorama'
      : savedMode === 'flat' || savedMode === '2d' ? 'flat'
      : (TIER === 'high' ? 'diorama' : 'flat'));
  let quality = PROFILE ? PROFILE.defaults.q : (TIER === 'lean' ? 1 : 2);
  let tier = TIER;
  /* 12.37.0: the player's DETAIL choice is the gate. Tier/quality keep
     governing DPR caps and mesh LOD, not whether the button works. */
  const effective = () => detail === 'diorama';
  const api = { available: false, enabled: detail === 'diorama', effective: false,
    mode: detail === 'diorama' ? 'DIORAMA' : 'FLAT', detail,
    stats: { rebuilds: 0, draws: 0 }, render: () => false };
  window.STARFALL_3D = api;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgbCache = new Map();
  const rgb = value => {
    const key = String(value || '#70cfff');
    let out = rgbCache.get(key);
    if (!out) {
      const s = key.replace('#', '');
      const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s.slice(0, 6), 16);
      out = Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [.35, .75, 1];
      if (rgbCache.size > 512) rgbCache.clear();
      rgbCache.set(key, out);
    }
    return out;
  };
  const tileColors = ART ? ART.TILE_3D : { void:'#18344d', nebula:'#67468f', asteroid:'#566574', hole:'#241b46', system:'#315e82', beacon:'#8a3448' };
  const planetColors = ART ? ART.PLANET_3D : { rocky:'#bd895d', ocean:'#318dc3', ice:'#b8e9f5', gas:'#c68a4e', ruins:'#9c78bd', forge:'#c65d32', beacon:'#ce687e' };
  const playerColors = ART ? ART.PCOL_3D : ['#63eaff','#ffd166','#8ef0a0','#ff8fb1','#b28bff','#ffa95c'];
  const vertex = `attribute vec3 aPos; attribute vec3 aColor; attribute vec3 aNormal; uniform float uTilt; uniform float uScale; uniform vec2 uShift; varying vec3 vColor; varying float vLight; void main(){ vec3 p=vec3(aPos.x*uScale+uShift.x,aPos.y*uScale+uShift.y,aPos.z*uScale); float y=p.y*cos(uTilt)+p.z*sin(uTilt); float z=p.y*sin(uTilt)-p.z*cos(uTilt); gl_Position=vec4(p.x,y,z,1.0); vColor=aColor; vec3 n=normalize(vec3(aNormal.x,aNormal.y*cos(uTilt)+aNormal.z*sin(uTilt),aNormal.y*sin(uTilt)-aNormal.z*cos(uTilt))); vLight=.48+.52*max(0.0,dot(n,normalize(vec3(-.35,.55,.76)))); }`;
  const fragment = `precision mediump float; varying vec3 vColor; varying float vLight; void main(){ gl_FragColor=vec4(vColor*(.72+.42*vLight),1.0); }`;
  let gl, program, buffers, loc, canvas, source, parent, lastW=0,lastH=0,pixelW=0,pixelH=0, tilt=0 /* 12.36.4: screen-space tilt compressed/shifted the whole overlay vs the 2D stage (Karl: things out of place); prisms now align hex-for-hex */, button, attempted=false, d3DprCap=D3_DPR_CAP;
  let meshState=null, meshVerts=0, refOrigin=null, refTile=0, meshDirty=true; // cached mesh: rebuild on state change only
  function compile(type, src) { const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function init(canvasId, sourceId, parentId) {
    if(attempted)return api.available; attempted=true;
    canvas=document.getElementById(canvasId); source=document.getElementById(sourceId);
    // tv.js passes document.body, play.js passes 'mapwrap' — accept both.
    // (Pre-12.29 this getElementById(element) returned null, so the overlay
    // silently never initialised on the TV page at all.)
    parent=(parentId && typeof parentId==='object') ? parentId : document.getElementById(parentId);
    if(!canvas || !source || !parent) return false;
    try {
      gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,stencil:false,powerPreference:'low-power',premultipliedAlpha:false});
      if(!gl) throw new Error('WebGL unavailable');
      program=gl.createProgram(); gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex)); gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment)); gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('WebGL link failed');
      gl.useProgram(program);
      buffers={p:gl.createBuffer(),c:gl.createBuffer(),n:gl.createBuffer()};
      loc={p:gl.getAttribLocation(program,'aPos'),c:gl.getAttribLocation(program,'aColor'),n:gl.getAttribLocation(program,'aNormal'),tilt:gl.getUniformLocation(program,'uTilt'),scale:gl.getUniformLocation(program,'uScale'),shift:gl.getUniformLocation(program,'uShift')};
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:none';
      source.style.transition='opacity .2s';
      /* Adopt the page's own DETAIL button when present (play.html puts
         it in the map button column under UNIT CMD); else float one. */
      button=document.getElementById('detailToggle');
      if(!button){button=document.createElement('button');button.type='button';parent.appendChild(button);}
      if(button.classList)button.classList.add('sf3d-toggle');
      button.addEventListener('click',()=>setDetail(detail==='diorama'?'flat':'diorama'));
      api.available=true;
      const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>resize()):null; if(ro)ro.observe(parent); else addEventListener('resize',resize,{passive:true}); resize();
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();api.available=false;api.effective=false;canvas.style.display='none';source.style.opacity='1';button.textContent='DETAIL: FLAT';button.setAttribute('aria-pressed','false');button.disabled=true;});
      applyVisibility();
      return true;
    } catch(err) { console.warn('STARFALL 3D renderer unavailable; using 2D fallback.',err); if(canvas)canvas.style.display='none'; if(source)source.style.opacity='1'; const b=document.getElementById('detailToggle'); if(b){b.textContent='DETAIL: FLAT';b.disabled=true;b.title='Diorama unavailable on this device (no WebGL) — flat 2D';} return false; }
  }
  function resize(){ if(!canvas||!parent)return; const r=parent.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,d3DprCap); const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height)),pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr)); if(w===lastW&&h===lastH&&pw===pixelW&&ph===pixelH)return;lastW=w;lastH=h;pixelW=pw;pixelH=ph;canvas.width=pw;canvas.height=ph;meshDirty=true;if(gl)gl.viewport(0,0,pw,ph); }
  function makeMesh(){return {p:[],c:[],n:[]};}
  function tri(m,a,b,c,col,n){const C=rgb(col);m.p.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);m.c.push(C[0],C[1],C[2],C[0],C[1],C[2],C[0],C[1],C[2]);m.n.push(n[0],n[1],n[2],n[0],n[1],n[2],n[0],n[1],n[2]);}
  function quad(m,a,b,c,d,col,n){tri(m,a,b,c,col,n);tri(m,a,c,d,col,n);}
  function hexPrism(m,x,y,rx,ry,col,z=.018,flat=false){const pts=[];for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/6;pts.push([x+Math.cos(a)*rx,y+Math.sin(a)*ry]);}for(let i=0;i<6;i++){const j=(i+1)%6;tri(m,[x,y,z],[pts[i][0],pts[i][1],z],[pts[j][0],pts[j][1],z],col,[0,0,1]);if(!flat)quad(m,[pts[i][0],pts[i][1],z],[pts[j][0],pts[j][1],z],[pts[j][0],pts[j][1],-.012],[pts[i][0],pts[i][1],-.012],shade(col,.58),[0,-.5,.8]);}}
  function shade(c,k){const a=rgb(c).map(v=>Math.round(clamp(v*k,0,1)*255).toString(16).padStart(2,'0'));return '#'+a.join('');}
  function sphere(m,x,y,z,r,col,segments=9,rings=6){for(let iy=0;iy<rings;iy++){const p0=-Math.PI/2+Math.PI*iy/rings,p1=-Math.PI/2+Math.PI*(iy+1)/rings;for(let ix=0;ix<segments;ix++){const t0=2*Math.PI*ix/segments,t1=2*Math.PI*(ix+1)/segments;const v=(p,t)=>[x+r*Math.cos(p)*Math.cos(t),y+r*Math.cos(p)*Math.sin(t),z+r*Math.sin(p)];const a=v(p0,t0),b=v(p0,t1),c=v(p1,t1),d=v(p1,t0),norm=[Math.cos((p0+p1)/2)*Math.cos((t0+t1)/2),Math.cos((p0+p1)/2)*Math.sin((t0+t1)/2),Math.sin((p0+p1)/2)];tri(m,a,b,c,col,norm);tri(m,a,c,d,col,norm);}}}
  function ring(m,x,y,z,r,col,segments=36){for(let i=0;i<segments;i++){const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;const p=[x+Math.cos(a)*r,y+Math.sin(a)*r,z],q=[x+Math.cos(b)*r,y+Math.sin(b)*r,z],p2=[x+Math.cos(a)*r*.94,y+Math.sin(a)*r*.94,z-.004],q2=[x+Math.cos(b)*r*.94,y+Math.sin(b)*r*.94,z-.004];quad(m,p,q,q2,p2,col,[0,0,1]);}}
  function ribbon(m,a,b,width,col,z=.055){const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,nx=-dy/len*width,ny=dx/len*width;quad(m,[a[0]+nx,a[1]+ny,z],[b[0]+nx,b[1]+ny,z],[b[0]-nx,b[1]-ny,z],[a[0]-nx,a[1]-ny,z],col,[0,0,1]);}
  function ship(m,x,y,r,col,kind){const z=.13,k=String(kind||'').toLowerCase(),put=(a,b,c,color=col)=>tri(m,[a[0],a[1],z],[b[0],b[1],z],[c[0],c[1],z+.025],color,[0,0,1]);const hull=(len,wide)=>{put([x-len*r,y-wide*r,z],[x-len*r*.7,y+wide*r,z], [x+len*r,y,z]);put([x-len*r,y-wide*r,z], [x+len*r,y,z],[x+len*r*1.22,y,z+.02],shade(col,.72));};
    if(/carrier|ark|colony|tender|hospital|medevac|transport/.test(k)){hull(1.0,.62);quad(m,[x-r*.45,y-r*.48,z+.035],[x+r*.45,y-r*.48,z+.035],[x+r*.45,y+r*.48,z+.035],[x-r*.45,y+r*.48,z+.035],shade(col,.62),[0,0,1]);for(let i=-1;i<=1;i++)sphere(m,x+i*r*.32,y-r*.12,z+.08,r*.12,'#bfeeff',7,4);}
    else if(/dread|battleship|battlecruiser|siege/.test(k)){hull(1.35,.48);for(let i=-1;i<=1;i++){const px=x+i*r*.42;quad(m,[px-r*.13,y-r*.64,z+.04],[px+r*.13,y-r*.64,z+.04],[px+r*.13,y+r*.64,z+.04],[px-r*.13,y+r*.64,z+.04],shade(col,.7),[0,0,1]);sphere(m,px,y,z+.09,r*.09,'#ffcf8b',7,4);}}
    else if(/explor|survey|scout|pathfinder|anomaly/.test(k)){hull(1.0,.32);ribbon(m,[x-r*.2,y-r*.25],[x-r*.55,y-r*.95],r*.025,'#b9efff',z+.07);ribbon(m,[x-r*.2,y+r*.25],[x-r*.55,y+r*.95],r*.025,'#b9efff',z+.07);sphere(m,x-r*.35,y,z+.09,r*.12,'#dffaff',8,5);}
    else if(/frigate|destroyer|corvette|interceptor|fighter/.test(k)){hull(1.1,.26);for(let i=-1;i<=1;i+=2)sphere(m,x-r*.2,y+i*r*.28,z+.07,r*.09,'#ffc98c',7,4);}
    else {hull(1,.4);sphere(m,x-r*.35,y,z+.07,r*.14,'#e7faff',7,4);}
  }
  function screen(x,y,w,h){return [x/w*2-1,1-y/h*2];}
  function render(state,project,opts={}){
    api.effective = api.available && effective();
    if(!api.effective||!state||!gl||!lastW||!lastH)return false;
    const w=lastW,h=lastH,tile=Number(opts.tileSize)||24,origin=project(0,0);
    if(!origin)return false;
    const scale=refTile?tile/refTile:1;
    /* Rebuild on state change (new state object per emit), resize, or a
       zoom jump the uniform would stretch too far. Camera drift/zoom
       between rebuilds is the uScale/uShift uniform — zero JS geometry
       work per frame (plan §4). */
    if(meshDirty||meshState!==state||!refOrigin||scale<0.85||scale>1.18){
    const w=lastW,h=lastH,mesh=makeMesh(),t=Number(opts.time)||0,seen=new Set(state.vis||[]),tiles=state.tiles||{};
    const addHex=(q,r,tile)=>{const p=project(q,r);if(!p||p.x < -90||p.y < -90||p.x>w+90||p.y>h+90)return;const xy=screen(p.x,p.y,w,h),radius=clamp((Number(opts.tileSize)||24)*.94/w*2, .012,.18),ry=radius*.86;const key=q+','+r,visible=seen.size===0||seen.has(key)||seen.has(`${q}:${r}`);if(!visible)return;if((!tile||tile.t==='void')&&!tile?.o)return; // empty void: no prism (depth comes from features)
      let col=tileColors[tile?.t]||'#18344d';if(tile?.o)col=shade(col,.88);const lod=(Number(opts.tileSize)||24)>=28?2:(Number(opts.tileSize)||24)>=16?1:0;hexPrism(mesh,xy[0],xy[1],radius,ry,col,.018,lod===0);
      if(tile?.t==='system'&&tile.s){const pc=planetColors[tile.s.k]||planetColors.rocky;const pr=radius*.34;if(lod===0)hexPrism(mesh,xy[0],xy[1]-ry*.18,pr,pr*.86,pc,.085,true);else sphere(mesh,xy[0],xy[1]-ry*.18,.085,pr,pc,lod===2?12:6,lod===2?8:3);if(lod>0)ring(mesh,xy[0],xy[1]-ry*.18,.09,pr*1.55,'#a6e7ff',lod===2?36:18);if(lod===2)sphere(mesh,xy[0]-pr*.28,xy[1]-ry*.18-pr*.35,.105,pr*.17,'#e8f5ff',7,4);}
      if(tile?.t==='hole'){sphere(mesh,xy[0],xy[1],.12,radius*.34,'#02030a',lod===2?12:7,lod===2?7:4);ring(mesh,xy[0],xy[1],.14,radius*.65,'#a68cff',lod===2?36:18);if(lod>0)ring(mesh,xy[0],xy[1],.145,radius*.48,'#5ad9ff',18);}
      if(tile?.t==='beacon'){sphere(mesh,xy[0],xy[1],.15,radius*.2,'#ff8a9b',8,5);}
      if(tile?.t==='asteroid'){for(let i=0;i<(lod===2?4:lod===1?2:0);i++){const a=i*1.57+q*.31+r*.19,rr=radius*(.22+(i%2)*.22);sphere(mesh,xy[0]+Math.cos(a)*radius*.48,xy[1]+Math.sin(a)*ry*.48,.08,rr,'#8193a3',6,3);}}
    };
    Object.entries(tiles).forEach(([k,tile])=>{let q,r;if(typeof tile.q==='number'&&typeof tile.r==='number'){q=tile.q;r=tile.r;}else{const parts=k.split(/[,:]/).map(Number);q=parts[0];r=parts[1];}if(Number.isFinite(q)&&Number.isFinite(r))addHex(q,r,tile);});
    (state.tradeRoutes||[]).filter(r=>r&&r.a&&r.b&&seen.has(r.a.q+','+r.a.r)&&seen.has(r.b.q+','+r.b.r)).forEach(r=>{const a=project(r.a.q,r.a.r),b=project(r.b.q,r.b.r);if(!a||!b)return;const A=screen(a.x,a.y,w,h),B=screen(b.x,b.y,w,h);const owner=(state.players||[]).find(x=>x.id===r.ownerPid);const cc=r.active===false?'#73869a':(playerColors[(owner?.color||0)%6]);ribbon(mesh,A,B,.0015,cc,.052);});
    (state.colonies||[]).filter(c=>seen.has(c.q+','+c.r)).forEach(c=>{const p=project(c.q,c.r);if(!p)return;const xy=screen(p.x,p.y,w,h),col=c.ownerPid?((state.players||[]).find(x=>x.id===c.ownerPid)?.color??0):0,cc=playerColors[col%playerColors.length];ring(mesh,xy[0],xy[1],.11,(Number(opts.tileSize)||24)*.78/w*2,cc);const base=clamp((Number(opts.tileSize)||24)*.24/w*2,.009,.05);for(let i=0;i<4+(c.buildings||[]).length&&i<9;i++){const bx=xy[0]+(i-2)*base*.75,by=xy[1];const ht=base*(1.2+(i%3)*.55);quad(mesh,[bx-base*.2,by,.12],[bx+base*.2,by,.12],[bx+base*.2,by-ht,.12],[bx-base*.2,by-ht,.12],i%2?cc:'#b7d9e9',[0,0,1]);}}
    );
    (state.strongholds||[]).filter(s=>s.seen!==false&&seen.has(s.q+','+s.r)).forEach(s=>{const p=project(s.q,s.r);if(!p)return;const xy=screen(p.x,p.y,w,h),rr=(Number(opts.tileSize)||24)*.3/w*2;hexPrism(mesh,xy[0],xy[1],rr,rr*.8,'#9b526d',.12);});
    (state.fleets||[]).filter(f=>f&&Number.isFinite(f.q)&&Number.isFinite(f.r)&&(f.owner==='terran'||f.type==='leviathan'||seen.has(f.q+','+f.r))).forEach(f=>{const p=project(f.q,f.r);if(!p)return;const xy=screen(p.x,p.y,w,h),owner=(state.players||[]).find(x=>x.id===f.playerId),col=f.owner==='terran'?playerColors[(owner?.color||0)%6]:(f.owner==='syndicate'?'#ff9a3d':f.owner==='choir'?'#d36bff':f.owner==='helix'?'#6cf0bc':'#ff647f');ship(mesh,xy[0],xy[1],clamp((Number(opts.tileSize)||24)*.27/w*2,.008,.05),col,f.unitDesign);});
    const upload=(name,data,size)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(loc[name]);gl.vertexAttribPointer(loc[name],size,gl.FLOAT,false,0,0);};
    upload('p',mesh.p,3);upload('c',mesh.c,3);upload('n',mesh.n,3);
    meshState=state;refOrigin=origin;refTile=tile;meshVerts=mesh.p.length/3;meshDirty=false;api.stats.rebuilds++;
    }
    const s2=tile/refTile,dx=origin.x-s2*refOrigin.x,dy=origin.y-s2*refOrigin.y;
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
    gl.uniform1f(loc.tilt,tilt);gl.uniform1f(loc.scale,s2);
    if(gl.uniform2f)gl.uniform2f(loc.shift,2*dx/w,(1-s2)-2*dy/h);
    for(const name of ['p','c','n']){gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);gl.enableVertexAttribArray(loc[name]);gl.vertexAttribPointer(loc[name],3,gl.FLOAT,false,0,0);}
    gl.drawArrays(gl.TRIANGLES,0,meshVerts);api.stats.draws++;
    return true;
  }
  function applyVisibility(){
    api.enabled=detail==='diorama';api.detail=detail;api.mode=detail==='diorama'?'DIORAMA':'FLAT';
    api.effective=api.available&&effective();
    if(canvas)canvas.style.display=api.effective?'block':'none';
    if(source)source.style.opacity=api.effective?STAGE_OPACITY_3D:'1';
    if(button){button.textContent='DETAIL: '+(api.effective?'DIORAMA':'FLAT');
      button.setAttribute('aria-pressed',String(api.effective));
      button.title=api.effective?'Diorama detail on — tap for flat 2D':'Flat 2D detail — tap for diorama';}
  }
  function setDetail(v){
    detail=v==='diorama'?'diorama':'flat';
    try{localStorage.setItem('starfallDetailMode',detail);
        localStorage.setItem('starfallGraphicsMode',detail==='diorama'?'3d':'2d');}catch(_){}
    meshDirty=true;applyVisibility();
  }
  api.setDprCap=v=>{const n=Math.max(.5,Math.min(2,Number(v)||1.5)); if(n!==d3DprCap){d3DprCap=n; lastW=0; resize();}};
  api.setQuality=(v,t)=>{quality=Math.max(0,Math.min(2,Number(v)||0));if(t)tier=t;applyVisibility();};
  api.setDetail=setDetail;
  api.init=init;api.render=render;
  api.setEnabled=v=>setDetail(v?'diorama':'flat'); // pre-12.29 compat
})();

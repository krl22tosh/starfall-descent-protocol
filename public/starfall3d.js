/* STARFALL 10.6.0 — shared lightweight WebGL scene renderer for browser, Android WebView and Android TV. */
(() => {
  'use strict';
  // 12.28.0 (Karl: TV app lagging/blurry/blocky): the 3D overlay dims the
  // crisp 2D map to 42% and rebuilds its whole mesh every 32ms — default to
  // 2D inside the Android TV app unless the user explicitly toggled 3D on.
  let savedMode=null; try { savedMode=localStorage.getItem('starfallGraphicsMode'); } catch (_) {}
  // 12.28.2: Shield-class profile defaults 3D on (GPU mesh, native DPR);
  // lean TV app stays 2D. A stored toggle always wins (resolveMode).
  const PROFILE = (() => { try { return window.SFDeviceProfile.detect(); } catch (_) { return null; } })();
  const D3_DPR_CAP = PROFILE ? PROFILE.defaults.d3DprCap : 1.5;
  const STAGE_OPACITY_3D = PROFILE ? PROFILE.defaults.stageOpacity3d : '.42';
  savedMode = window.SFDeviceProfile ? window.SFDeviceProfile.resolveMode(savedMode, PROFILE && PROFILE.tier)
    : (savedMode || (window.StarfallNative ? '2d' : '3d'));
  const api = { available: false, enabled: savedMode !== '2d', mode: savedMode === '2d' ? '2D' : '3D', render: () => false };
  window.STARFALL_3D = api;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = value => {
    const s = String(value || '#70cfff').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s.slice(0, 6), 16);
    return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [.35, .75, 1];
  };
  const tileColors = { void:'#18344d', nebula:'#67468f', asteroid:'#566574', hole:'#241b46', system:'#315e82', beacon:'#8a3448' };
  const planetColors = { rocky:'#bd895d', ocean:'#318dc3', ice:'#b8e9f5', gas:'#c68a4e', ruins:'#9c78bd', forge:'#c65d32', beacon:'#ce687e' };
  const vertex = `attribute vec3 aPos; attribute vec3 aColor; attribute vec3 aNormal; uniform float uTilt; varying vec3 vColor; varying float vLight; void main(){ float y=aPos.y*cos(uTilt)+aPos.z*sin(uTilt); float z=aPos.y*sin(uTilt)-aPos.z*cos(uTilt); gl_Position=vec4(aPos.x,y,z,1.0); vColor=aColor; vec3 n=normalize(vec3(aNormal.x,aNormal.y*cos(uTilt)+aNormal.z*sin(uTilt),aNormal.y*sin(uTilt)-aNormal.z*cos(uTilt))); vLight=.48+.52*max(0.0,dot(n,normalize(vec3(-.35,.55,.76)))); }`;
  const fragment = `precision mediump float; varying vec3 vColor; varying float vLight; void main(){ gl_FragColor=vec4(vColor*(.72+.42*vLight),1.0); }`;
  let gl, program, buffers, loc, canvas, source, parent, labels, labelCtx, lastW=0,lastH=0,pixelW=0,pixelH=0, tilt=.52, button, attempted=false, lastFrame=0, quality=2, d3DprCap=D3_DPR_CAP;
  function compile(type, src) { const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function init(canvasId, sourceId, parentId) {
    if(attempted)return api.available; attempted=true;
    canvas=document.getElementById(canvasId); source=document.getElementById(sourceId); parent=document.getElementById(parentId);
    if(!canvas || !source || !parent) return false;
    try {
      gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,stencil:false,powerPreference:'low-power',premultipliedAlpha:false});
      if(!gl) throw new Error('WebGL unavailable');
      program=gl.createProgram(); gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex)); gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment)); gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('WebGL link failed');
      gl.useProgram(program);
      buffers={p:gl.createBuffer(),c:gl.createBuffer(),n:gl.createBuffer()};
      loc={p:gl.getAttribLocation(program,'aPos'),c:gl.getAttribLocation(program,'aColor'),n:gl.getAttribLocation(program,'aNormal'),tilt:gl.getUniformLocation(program,'uTilt')};
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:'+(api.enabled?'block':'none');
      source.style.opacity=api.enabled?STAGE_OPACITY_3D:'1'; source.style.transition='opacity .2s';
      labels=document.createElement('canvas'); labels.setAttribute('aria-hidden','true'); labels.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;display:'+(api.enabled?'block':'none'); parent.appendChild(labels); labelCtx=labels.getContext('2d');
      button=document.createElement('button'); button.type='button'; button.className='sf3d-toggle'; button.textContent=api.enabled?'3D VIEW':'2D VIEW'; button.setAttribute('aria-pressed',String(api.enabled)); button.title='Switch between 3D and classic 2D map';
      button.addEventListener('click',()=>{api.enabled=!api.enabled; api.mode=api.enabled?'3D':'2D'; try{localStorage.setItem('starfallGraphicsMode',api.enabled?'3d':'2d');}catch(_){} canvas.style.display=api.enabled?'block':'none'; if(labels)labels.style.display=api.enabled?'block':'none'; source.style.opacity=api.enabled?STAGE_OPACITY_3D:'1'; button.textContent=api.enabled?'3D VIEW':'2D VIEW'; button.setAttribute('aria-pressed',String(api.enabled));});
      parent.appendChild(button);
      api.available=true; api.mode=api.enabled?'3D':'2D';
      const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>resize()):null; if(ro)ro.observe(parent); else addEventListener('resize',resize,{passive:true}); resize();
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();api.available=false;canvas.style.display='none';if(labels)labels.style.display='none';source.style.opacity='1';button.textContent='2D FALLBACK';button.disabled=true;});
      return true;
    } catch(err) { console.warn('STARFALL 3D renderer unavailable; using 2D fallback.',err); if(canvas)canvas.style.display='none'; if(source)source.style.opacity='1'; return false; }
  }
  function resize(){ if(!canvas||!parent)return; const r=parent.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,d3DprCap); const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height)),pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr)); if(w===lastW&&h===lastH&&pw===pixelW&&ph===pixelH)return;lastW=w;lastH=h;pixelW=pw;pixelH=ph;canvas.width=pw;canvas.height=ph;if(labels){labels.width=pw;labels.height=ph;}if(gl)gl.viewport(0,0,pw,ph); }
  function makeMesh(){return {p:[],c:[],n:[]};}
  function tri(m,a,b,c,col,n){const C=rgb(col);for(const v of [a,b,c]){m.p.push(v[0],v[1],v[2]);m.c.push(C[0],C[1],C[2]);m.n.push(n[0],n[1],n[2]);}}
  function quad(m,a,b,c,d,col,n){tri(m,a,b,c,col,n);tri(m,a,c,d,col,n);}
  function hexPrism(m,x,y,rx,ry,col,z=.018){const pts=[];for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/6;pts.push([x+Math.cos(a)*rx,y+Math.sin(a)*ry]);}for(let i=0;i<6;i++){const j=(i+1)%6;tri(m,[x,y,z],[pts[i][0],pts[i][1],z],[pts[j][0],pts[j][1],z],col,[0,0,1]);quad(m,[pts[i][0],pts[i][1],z],[pts[j][0],pts[j][1],z],[pts[j][0],pts[j][1],-.012],[pts[i][0],pts[i][1],-.012],shade(col,.58),[0,-.5,.8]);}}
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
    if(!api.available||!api.enabled||!state||!gl||!lastW||!lastH)return false;
    const now=performance.now(); const interval=[Infinity,100,32][quality]??32; if(now-lastFrame<interval)return true; lastFrame=now; // 12.28.0: LOW quality stops mesh rebuilds, MEDIUM slows them
    const w=lastW,h=lastH,mesh=makeMesh(),t=Number(opts.time)||0,seen=new Set(state.vis||[]),tiles=state.tiles||{};
    const addHex=(q,r,tile)=>{const p=project(q,r);if(!p||p.x < -90||p.y < -90||p.x>w+90||p.y>h+90)return;const xy=screen(p.x,p.y,w,h),radius=clamp((Number(opts.tileSize)||24)*.94/w*2, .012,.18),ry=radius*.86;const key=q+','+r,visible=seen.size===0||seen.has(key)||seen.has(`${q}:${r}`);let col=tileColors[tile?.t]||'#18344d';if(!visible)col='#08121e';if(tile?.o)col=shade(col,.88);hexPrism(mesh,xy[0],xy[1],radius,ry,col,.018);
      if(tile?.t==='system'&&tile.s){const pc=planetColors[tile.s.k]||planetColors.rocky;const pr=radius*.34;sphere(mesh,xy[0],xy[1]-ry*.18,.085,pr,pc,12,8);ring(mesh,xy[0],xy[1]-ry*.18,.09,pr*1.55,'#a6e7ff');sphere(mesh,xy[0]-pr*.28,xy[1]-ry*.18-pr*.35,.105,pr*.17,'#e8f5ff',7,4);}
      if(tile?.t==='hole'){sphere(mesh,xy[0],xy[1],.12,radius*.34,'#02030a',12,7);ring(mesh,xy[0],xy[1],.14,radius*.65,'#a68cff');ring(mesh,xy[0],xy[1],.145,radius*.48,'#5ad9ff');}
      if(tile?.t==='beacon'){sphere(mesh,xy[0],xy[1],.15,radius*.2,'#ff8a9b',8,5);}
      if(tile?.t==='asteroid'){for(let i=0;i<4;i++){const a=i*1.57+q*.31+r*.19,rr=radius*(.22+(i%2)*.22);sphere(mesh,xy[0]+Math.cos(a)*radius*.48,xy[1]+Math.sin(a)*ry*.48,.08,rr,'#8193a3',7,4);}}
    };
    Object.entries(tiles).forEach(([k,tile])=>{let q,r;if(typeof tile.q==='number'&&typeof tile.r==='number'){q=tile.q;r=tile.r;}else{const parts=k.split(/[,:]/).map(Number);q=parts[0];r=parts[1];}if(Number.isFinite(q)&&Number.isFinite(r))addHex(q,r,tile);});
    (state.tradeRoutes||[]).filter(r=>r&&r.a&&r.b).forEach(r=>{const a=project(r.a.q,r.a.r),b=project(r.b.q,r.b.r);if(!a||!b)return;const A=screen(a.x,a.y,w,h),B=screen(b.x,b.y,w,h);const owner=(state.players||[]).find(x=>x.id===r.ownerPid);const cc=r.active===false?'#73869a':(['#63eaff','#ffd166','#8ef0a0','#ff8fb1','#b28bff','#ffa95c'][(owner?.color||0)%6]);ribbon(mesh,A,B,.0015,cc,.052);});
    (state.colonies||[]).forEach(c=>{const p=project(c.q,c.r);if(!p)return;const xy=screen(p.x,p.y,w,h),col=c.ownerPid?((state.players||[]).find(x=>x.id===c.ownerPid)?.color??0):0,colors=['#63eaff','#ffd166','#8ef0a0','#ff8fb1','#b28bff','#ffa95c'];const cc=colors[col%colors.length];ring(mesh,xy[0],xy[1],.11,(Number(opts.tileSize)||24)*.78/w*2,cc);const base=clamp((Number(opts.tileSize)||24)*.24/w*2,.009,.05);for(let i=0;i<4+(c.buildings||[]).length&&i<9;i++){const bx=xy[0]+(i-2)*base*.75,by=xy[1];const ht=base*(1.2+(i%3)*.55);quad(mesh,[bx-base*.2,by,.12],[bx+base*.2,by,.12],[bx+base*.2,by-ht,.12],[bx-base*.2,by-ht,.12],i%2?cc:'#b7d9e9',[0,0,1]);}}
    );
    (state.strongholds||[]).forEach(s=>{const p=project(s.q,s.r);if(!p)return;const xy=screen(p.x,p.y,w,h),rr=(Number(opts.tileSize)||24)*.3/w*2;hexPrism(mesh,xy[0],xy[1],rr,rr*.8,'#9b526d',.12);});
    (state.fleets||[]).filter(f=>f&&Number.isFinite(f.q)&&Number.isFinite(f.r)).forEach(f=>{const p=project(f.q,f.r);if(!p)return;const xy=screen(p.x,p.y,w,h),owner=(state.players||[]).find(x=>x.id===f.playerId),colors=['#63eaff','#ffd166','#8ef0a0','#ff8fb1','#b28bff','#ffa95c'];const col=f.owner==='terran'?colors[(owner?.color||0)%6]:(f.owner==='syndicate'?'#ff9a3d':f.owner==='choir'?'#d36bff':f.owner==='helix'?'#6cf0bc':'#ff647f');ship(mesh,xy[0],xy[1],clamp((Number(opts.tileSize)||24)*.27/w*2,.008,.05),col,f.unitDesign);});
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniform1f(loc.tilt,tilt);
    const upload=(name,data,size)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(loc[name]);gl.vertexAttribPointer(loc[name],size,gl.FLOAT,false,0,0);};
    upload('p',mesh.p,3);upload('c',mesh.c,3);upload('n',mesh.n,3);gl.drawArrays(gl.TRIANGLES,0,mesh.p.length/3);
    if(labelCtx&&labels){const dpr=canvas.width/Math.max(1,w);labelCtx.setTransform(dpr,0,0,dpr,0,0);labelCtx.clearRect(0,0,w,h);labelCtx.textAlign='center';labelCtx.textBaseline='middle';labelCtx.lineJoin='round';const fs=clamp((Number(opts.tileSize)||24)*.28,8,15);labelCtx.font=`700 ${fs}px system-ui,sans-serif`;labelCtx.shadowColor='#020711';labelCtx.shadowBlur=4;Object.entries(tiles).forEach(([k,tile])=>{if(!tile||!tile.s||!tile.s.n)return;const parts=k.split(',').map(Number),q=Number.isFinite(tile.q)?tile.q:parts[0],r=Number.isFinite(tile.r)?tile.r:parts[1];if(seen.size&&!seen.has(`${q},${r}`))return;const p=project(q,r);if(!p||p.x<0||p.x>w||p.y<0||p.y>h)return;labelCtx.fillStyle='#d9efff';labelCtx.fillText(String(tile.s.n).slice(0,24),p.x,p.y+(Number(opts.tileSize)||24)*1.13);});(state.colonies||[]).forEach(c=>{const p=project(c.q,c.r);if(!p||p.x<0||p.x>w||p.y<0||p.y>h)return;labelCtx.fillStyle='#f4fbff';labelCtx.fillText(String(c.name||'COLONY').slice(0,22),p.x,p.y+(Number(opts.tileSize)||24)*1.32);});labelCtx.shadowBlur=0;}return true;
  }
  api.setDprCap=v=>{const n=Math.max(.5,Math.min(2,Number(v)||1.5)); if(n!==d3DprCap){d3DprCap=n; lastW=0; resize();}}; api.setQuality=v=>{quality=Math.max(0,Math.min(2,Number(v)||0));const show=api.enabled&&quality>0;if(canvas)canvas.style.display=show?'block':'none';if(labels)labels.style.display=show?'block':'none';if(source)source.style.opacity=show?STAGE_OPACITY_3D:'1';};
  api.init=init;api.render=render;api.setEnabled=v=>{api.enabled=!!v;api.mode=api.enabled?'3D':'2D';try{localStorage.setItem('starfallGraphicsMode',api.enabled?'3d':'2d');}catch(_){}const show=api.enabled&&quality>0;if(canvas)canvas.style.display=show?'block':'none';if(labels)labels.style.display=show?'block':'none';if(source)source.style.opacity=show?STAGE_OPACITY_3D:'1';if(button){button.textContent=api.enabled?'3D VIEW':'2D VIEW';button.setAttribute('aria-pressed',String(api.enabled));}};
})();

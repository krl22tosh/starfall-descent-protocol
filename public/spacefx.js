/* STARFALL hybrid space backdrop: WebGL shader with a Canvas 2D fallback.
   12.31.0 Phase 3: backdrop tint follows the home galaxy hue (plan §8) —
   galaxy colour lives in terrain/backdrop, never in ownership colours. */
(() => {
  let canvas = document.getElementById('spacefx'); if (!canvas) return;
  const api = { ready: false, mode: 'canvas', enabled: true, draw: () => {} }; window.STARFALL_SPACEFX = api;
  let gl = null, program = null, buffer = null, ctx = null, w = 0, h = 0, dpr = 1, stars = [];
  let tintHue = 190, tintVec = [.14, .74, .86]; // home-galaxy cyan-teal until tv.js reports the real hue
  // 12.28.2: Shield-class profile raises the backdrop cap (GPU shader);
  // lean/browser keep 1.0 so the projector never pays for it.
  let dprCap = 1; try { dprCap = window.SFDeviceProfile.detect().defaults.spacefxDprCap; } catch (_) {}
  const vertex = 'attribute vec2 p; void main(){ gl_Position=vec4(p,0.0,1.0); }';
  const fragment = `precision mediump float; uniform vec2 res; uniform float time; uniform vec3 tint;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
    void main(){ vec2 uv=gl_FragCoord.xy/res; vec2 p=uv*2.0-1.0; p.x*=res.x/res.y;
      float n=0.0; float amp=.55; vec2 q=p*1.7+vec2(time*.012,-time*.008);
      for(int i=0;i<3;i++){ n+=noise(q)*amp; q*=2.03; amp*=.52; }
      float cloud=smoothstep(.38,.82,n); float band=exp(-pow((p.y+.22*sin(p.x*1.7+time*.04))/.62,2.0));
      vec3 col=vec3(.008,.018,.045); col+=tint*.30*cloud*band*.72; col+=mix(vec3(.018,.12,.22),tint*.24,.55)*smoothstep(.48,.9,noise(p*3.0+4.))*band*.55;
      float stars=step(.9975,hash(floor(uv*res*.34))); col+=vec3(.5,.72,1.)*stars*(.55+.45*sin(time*2.0+uv.x*80.));
      float vign=1.0-smoothstep(.35,1.5,length(p)); col*=.55+.45*vign; gl_FragColor=vec4(col,1.0); }`;
  function shader(type, source) { const s=gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; }
  function resize(){ dpr=Math.min(devicePixelRatio||1,dprCap); w=innerWidth; h=innerHeight; canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr); canvas.style.width=w+'px'; canvas.style.height=h+'px'; if(gl)gl.viewport(0,0,canvas.width,canvas.height); if(ctx){ctx.setTransform(dpr,0,0,dpr,0,0);stars=Array.from({length:180},()=>({x:Math.random()*w,y:Math.random()*h,r:.3+Math.random()*1.1,a:.2+Math.random()*.65,s:.15+Math.random()*.6}));}}
  try {
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
    if(gl){ program=gl.createProgram(); gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex)); gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment)); gl.linkProgram(program); if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader link failed'); gl.useProgram(program);
      buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const loc=gl.getAttribLocation(program,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0); api.mode='webgl';
    } else throw Error('WebGL unavailable');
  } catch (_) { gl=null; const fallback=document.createElement('canvas'); fallback.id='spacefx'; fallback.setAttribute('aria-hidden','true'); fallback.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;display:block;z-index:0;pointer-events:none'; canvas.replaceWith(fallback); canvas=fallback; ctx=canvas.getContext('2d'); api.mode='canvas'; }
  resize(); addEventListener('resize',resize,{passive:true});
  api.ready=true;
  api.setEnabled=v=>{api.enabled=!!v;canvas.style.display=api.enabled?'':'none';}; // 12.28.0: LOW quality stops the backdrop shader
  api.setGalaxyTint=hue=>{const h=((Number(hue)||190)%360+360)%360; if(h===tintHue)return; tintHue=h; try{tintVec=window.SFArt.galaxyTint(h).vec;}catch(_){}}; api.galaxyTint=()=>tintHue;
  api.setDprCap=v=>{const n=Math.max(.5,Math.min(2,Number(v)||1)); if(n!==dprCap){dprCap=n; resize();}}; // 12.28.2 profile/quality cap
  api.draw=(t)=>{ if(!api.ready||!api.enabled)return; if(gl){ gl.useProgram(program); gl.uniform2f(gl.getUniformLocation(program,'res'),canvas.width,canvas.height); gl.uniform1f(gl.getUniformLocation(program,'time'),t); const tl=gl.getUniformLocation(program,'tint'); if(tl)gl.uniform3f(tl,tintVec[0],tintVec[1],tintVec[2]); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }
    else if(ctx){ ctx.clearRect(0,0,w,h); const g=ctx.createRadialGradient(w*.52,h*.48,0,w*.52,h*.48,Math.max(w,h)*.78); g.addColorStop(0,'#0a1d36');g.addColorStop(.52,'#050c1b');g.addColorStop(1,'#02050d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      [[.18,.28,.43,tintVec.map(v=>Math.round(v*255)).join(',')],[.7,.62,.48,'30,105,190'],[.52,.15,.32,tintVec.map(v=>Math.round(v*200)).join(',')],[.85,.2,.3,'25,175,165']].forEach(([x,y,r,c],i)=>{const px=w*(x+.012*Math.sin(t*.08+i)),py=h*(y+.015*Math.cos(t*.06+i));const a=ctx.createRadialGradient(px,py,0,px,py,w*r);a.addColorStop(0,`rgba(${c},.17)`);a.addColorStop(1,`rgba(${c},0)`);ctx.fillStyle=a;ctx.fillRect(0,0,w,h);});
      stars.forEach(s=>{ctx.globalAlpha=s.a*(.65+.35*Math.sin(t*s.s+s.x));ctx.fillStyle='#d9efff';ctx.fillRect((s.x+t*s.s*2)%w,s.y,s.r,s.r);});ctx.globalAlpha=1;
    }
  };
})();

/* STARFALL — TV / bridge display. Canvas map renderer + HUD. Runs on the Shield TV's Chrome. */
(() => {
  const socket = io(), $ = id => document.getElementById(id), SFx = window.SF, S3 = SFx.S3;
  /* 12.29.0 Phase 1: palette/hash/tables live in the shared art module
     (public/art.js) so TV, phone and overlay stop drifting apart. */
  const ART = window.SFArt;
  const FC = ART.FC, GLYPH = ART.GLYPH, KCOL = ART.KCOL;
  const PCOL = ART.PCOL_STD.slice(); // mutable: palette pref swaps in place
  const EDGE = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]];
  const stage = $('stage'), ctx = stage.getContext('2d');
  const BROADCAST = document.documentElement.classList.contains('sf-broadcast-mode');
  const NATIVE_TV = !!window.StarfallNative; // Android TV app (Shield/projector)
  // 12.28.2: Shield-class = HIGH + GPU layers at native DPR; projector/unknown
  // TV stays lean MEDIUM/2D; browser unchanged. Stored choices win.
  const PROFILE = (() => { try { return window.SFDeviceProfile.detect(); } catch (_) { return { tier: NATIVE_TV ? 'lean' : 'browser', label: NATIVE_TV ? 'TV \u00b7 LEAN' : 'BROWSER', defaults: { q: NATIVE_TV ? 1 : 2 } }; } })();
  let S = null, vis = new Set(), first = true, lastFx = 0, W = 0, H = 0, dpr = 1, size = 30, ox = 0, oy = 0, T = 0, dprBudget = 8.3e6, dprMin = 1, mapBox = { x: 0, y: 0, w: 0, h: 0 };
  let stat = null, statOld = null, statFade = 1, statDirty = true, lastTileCount = -1, bgLayer = null, starLayer = null, vignette = null;
  /* 12.31.0 Phase 3 layered bakes: terrain (stat/statView) + nebula drift
     bake + territory border bake, all pooled offscreen canvases blitted
     into the stage — no new DOM/fullscreen layer (plan §4: layers ≤ 3).
     LOW quality bakes everything into terrain (single blit, no motion). */
  let statNeb = null, statBorder = null, statOldNeb = null, statOldBorder = null;
  const anims = {}, ghosts = {}, cursors = {}, fxQueue = [], bannerQ = [], parts = [], floats = [], rings = [], beams = [];
  let curFx = null, bannerBusy = false, shake = 0, flash = 0;
  /* 12.39.0 one overlay card at a time: banner/tech/achievement/recap share bannerQ; council/surge/victory pause the queue. */
  let ovCurrent = null, ovTimer = 0, ovShownAt = 0, councilHiddenKey = '', surgeHiddenId = null;
  const hash = ART.hash;
  const rem = () => innerWidth / 120;
  const cam = { z: 1.08, x: 0, y: 0, tz: 1.08, tx: 0, ty: 0, hold: 0, ready: false };
  let skew = 0, lastRecapId = null, recapTimer = 0, sgLive = null, sgLastCount = null, sgPhase = '';
  let lastCombat = -99, lastMood = '', moodT = 0, lastNarr = null, lastPhase = 'play', sysTiles = [], nextComet = 6, voiceOn = true, ttsMode = 'browser';
  const comets = [], pings = [];
  const mapCenter = () => ({ x: ox + S3 * size * (SFx.W - .5) / 2, y: oy + 1.5 * size * (SFx.H - 1) / 2 });
  const snd = (n, q, r, o) => { if (!window.SFX || !SFX.ready) return; let pan = 0; if (q != null && W) pan = Math.max(-.7, Math.min(.7, (P(q, r).x / W * 2 - 1) * .7)); SFX.play(n, { pan, ...(o || {}) }); };
  let lastActionT = 0; function focus(x, y, z, hold, force) { if (fxQueue.length > 8 && !force) return; lastActionT = T; cam.tx = x; cam.ty = y; cam.tz = Math.min(Math.max(Number(z)||1, 1.72, homeCache.z * 1.12), 60 / Math.max(1, size));  cam.hold = hold; }

  /* ───────── layout ───────── */
  function layout() {
    W = innerWidth; H = innerHeight; dpr = pickDpr();
    stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr);
    const r = rem(), mx = 0.6 * r, my = 4.2 * r, mw = W - 2 * mx, mh = H - my - 7.2 * r; // 12.26 broadcast: galaxy fills the screen, HUD hugs edges
    mapBox = { x: mx, y: my, w: mw, h: mh };
    size = Math.min(mw / (S3 * (SFx.W + .5)), mh / (1.5 * SFx.H + .5));
    ox = mx + (mw - S3 * size * (SFx.W + .5)) / 2 + S3 * size / 2; oy = my + (mh - size * (1.5 * SFx.H + .5)) / 2 + size;
    // 12.28.1: background layers must ALWAYS exist. buildBackground() used to
    // run only when spacefx was not ready, but spacefx sets ready=true
    // synchronously, so bg/star/vignette stayed null forever. That threw at
    // the vignette draw (after the map, silently killing banners/3D) — and
    // once 12.28.0 LOW quality disabled spacefx, the null drawImage moved
    // BEFORE the map: HUD alive, galaxy invisible (Karl's cycle-21 photo).
    if (!bgLayer || !starLayer || !vignette || bgLayer.width !== stage.width || bgLayer.height !== stage.height) buildBackground();
    stat = null; statOld = null; statNeb = null; statBorder = null; statOldNeb = null; statOldBorder = null; statView = null; statViewNeb = null; statViewBorder = null; statViewCam = null; statDirty = true;
  }
  const P = (q, r) => ({ x: ox + S3 * size * (q + r / 2), y: oy + 1.5 * size * r });
  const hexPath = ART.hexPath;

  /* ───────── background ───────── */
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); return [c, g]; }
  function buildBackground() {
    let [c, g] = mkCanvas(W, H); bgLayer = c;
    const bg = g.createRadialGradient(W * .5, H * .4, 0, W * .5, H * .5, W * .75); bg.addColorStop(0, '#0b1d36'); bg.addColorStop(.55, '#050c1b'); bg.addColorStop(1, '#02050d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const blobs = [[.18, .3, .4, '120,60,200', .16], [.7, .65, .45, '40,120,200', .15], [.5, .15, .3, '200,60,140', .09], [.85, .2, .35, '40,200,180', .09], [.3, .85, .35, '90,70,220', .12]];
    blobs.forEach(([x, y, r, col, a]) => { const gr = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
    [c, g] = mkCanvas(W * 2, H); starLayer = c;
    for (let i = 0; i < 900; i++) { const x = Math.random() * W * 2, y = Math.random() * H, s = Math.random() < .93 ? Math.random() * 1.1 + .3 : Math.random() * 1.8 + 1; g.fillStyle = `rgba(${200 + Math.random() * 55 | 0},${220 + Math.random() * 35 | 0},255,${.25 + Math.random() * .7})`; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    [c, g] = mkCanvas(W, H); vignette = c;
    const v = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.7)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  }

  /* ───────── static map layer (rebuilt whenever state changes) ───────── */
  function planet(g, x, y, r, kind, seed) {
    const [lt, dk] = KCOL[kind] || KCOL.rocky;
    const halo = g.createRadialGradient(x, y, r * .6, x, y, r * 2.4); halo.addColorStop(0, withHexAlpha(lt, '55')); halo.addColorStop(1, withHexAlpha(lt, '00')); g.fillStyle = halo; g.beginPath(); g.arc(x, y, r * 2.4, 0, 7); g.fill();
    if (kind === 'gas') { g.strokeStyle = withHexAlpha(lt, 'aa'); g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, r * 1.8, r * .5, -.4, 0, 7); g.stroke(); }
    const gr = g.createRadialGradient(x - r * .4, y - r * .4, r * .1, x, y, r); gr.addColorStop(0, lt); gr.addColorStop(1, dk); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    // Stable seeded surface detail keeps the map painterly without flicker.
    g.save(); g.beginPath(); g.arc(x, y, r * .98, 0, 7); g.clip();
    if (kind === 'ice') { g.fillStyle = '#ffffffaa'; g.beginPath(); g.ellipse(x, y - r * .6, r * .55, r * .22, 0, 0, 7); g.fill(); }
    if (kind === 'forge') { g.strokeStyle = '#ffd27a'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - r * .6 + i * r * .5, y - r * .5); g.lineTo(x - r * .2 + i * r * .4, y + r * .6); g.stroke(); } }
    if (kind === 'ruins') { g.fillStyle = '#e6d0ff'; for (let i = 0; i < 5; i++) { const a = i * 1.26 + seed; g.fillRect(x + Math.cos(a) * r * .6 - 1, y + Math.sin(a) * r * .6 - 1, 2, 2); } }
    if (kind === 'ocean') { g.fillStyle = '#7bd36a88'; for (let i = 0; i < 4; i++) { const a = seed + i * 2.4, px = x + Math.cos(a) * r * .48, py = y + Math.sin(a) * r * .48; g.beginPath(); g.ellipse(px, py, r * (.22 + hash(i, seed) * .16), r * (.12 + hash(seed, i) * .1), a, 0, 7); g.fill(); } }
    if (kind === 'gas') { g.globalAlpha = .34; for (let i = 0; i < 5; i++) { const yy = y - r * .72 + i * r * .35; g.fillStyle = i % 2 ? '#fff' : dk; g.fillRect(x - r, yy, r * 2, Math.max(1, r * .08)); } g.globalAlpha = 1; }
    for (let i = 0; i < 7; i++) { const a = seed + i * 2.399, d = r * (.22 + hash(i, seed) * .52); g.fillStyle = `rgba(255,255,255,${.06 + hash(seed, i) * .1})`; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (.08 + hash(i + 3, seed) * .12), r * (.04 + hash(seed, i + 4) * .08), a, 0, 7); g.fill(); }
    g.restore();
    // Atmosphere rim and terminator give each world a stronger spherical read.
    g.strokeStyle = lt + 'bb'; g.lineWidth = Math.max(1, r * .07); g.shadowColor = lt; g.shadowBlur = r * .45; g.beginPath(); g.arc(x, y, r * .97, -2.1, 1.2); g.stroke(); g.shadowBlur = 0;
    const shade = g.createLinearGradient(x - r * .15, y - r, x + r, y + r * .25); shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#02061088'); g.fillStyle = shade; g.beginPath(); g.arc(x, y, r * .96, 0, 7); g.fill();
  }
  /* 12.30.0 Phase 2: galaxies as continents. Public universeMap carries the
   * home silhouette in full and distant galaxies as unresolved smudges
   * until discovered (name + mask then, never per-tile detail). */
  const galaxiesOf = () => (S && S.universeMap && S.universeMap.galaxies) || [];
  const galaxyById = id => galaxiesOf().find(g => g.id === id) || null;
  function maskGalaxyAt(q, r) {
    const col = q + Math.floor(r / 2), mx = Math.floor(col / 3), my = Math.floor(r / 3);
    if (mx < 0 || mx >= 40 || my < 0 || my >= 24) return null;
    for (const gal of galaxiesOf()) {
      if (!gal.mask || !gal.mask[my]) continue;
      const ch = gal.mask[my][mx];
      if (ch === '#' || ch === '+') return gal;
    }
    return null;
  }
  let universeLayer = null, universeSig = '';
  function bakeUniverseLayer() {
    const gals = galaxiesOf();
    const owned = Object.entries(S.tiles || {}).filter(([, t]) => t.o).map(([k, t]) => k + t.o).join('|');
    const sig = gals.map(g => g.id + ':' + (g.discovered ? 1 : 0) + ':' + g.hue).join(',') + '|' + owned.length + '|' + hash(owned.length, S.turn);
    if (universeLayer && sig === universeSig) return universeLayer;
    universeSig = sig;
    const c = document.createElement('canvas'); c.width = 960; c.height = 540;
    const g = c.getContext('2d');
    const cw = 960 / 40, ch = 540 / 24;
    for (const gal of gals) {
      if (gal.discovered && gal.mask) {
        for (let my = 0; my < 24; my++) for (let mx = 0; mx < 40; mx++) {
          const cell = gal.mask[my][mx];
          if (cell === '.') continue;
          g.fillStyle = `hsla(${gal.hue},85%,${cell === '#' ? 62 : 48}%,${cell === '#' ? .34 : .2})`;
          g.fillRect(mx * cw - 1, my * ch - 1, cw + 2, ch + 2);
        }
      } else if (!gal.discovered) {
        /* Unresolved signal: a soft smudge, no silhouette, no name. */
        const cx = (gal.centre.q + Math.floor(gal.centre.r / 2)) / SFx.W * 960;
        const cy = gal.centre.r / SFx.H * 540, rad = Math.max(26, gal.radius / SFx.W * 960);
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr.addColorStop(0, `hsla(${gal.hue},80%,65%,.4)`);
        gr.addColorStop(.6, `hsla(${gal.hue},80%,55%,.16)`);
        gr.addColorStop(1, `hsla(${gal.hue},80%,55%,0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
      }
    }
    /* Territory washes: owned explored hexes aggregated to mask cells. */
    const wash = {};
    for (const [k, t] of Object.entries(S.tiles || {})) {
      if (!t.o) continue;
      const { q, r } = SFx.parse(k), col = q + Math.floor(r / 2);
      const cell = Math.floor(col / 3) + ',' + Math.floor(r / 3) + '|' + t.o;
      wash[cell] = (wash[cell] || 0) + 1;
    }
    for (const cell in wash) {
      const [mx, my, own] = [Number(cell.split(',')[0]), Number(cell.split(',')[1].split('|')[0]), cell.split('|')[1]];
      g.fillStyle = territoryColor(own) + '55';
      g.fillRect(mx * cw, my * ch, cw, ch);
    }
    universeLayer = c;
    return c;
  }
  function drawUniverseLayer() {
    const layer = bakeUniverseLayer();
    const x0 = ox - S3 * size * .5, y0 = oy - size * .75;
    ctx.drawImage(layer, x0, y0, S3 * size * SFx.W, 1.5 * size * SFx.H);
    ART.drawCrossingArcs(ctx, (S.newWorld || {}).crossings, (q, r) => P(q, r), size, T, REDUCED); /* 12.35.0 arcs crawl across the dark at universe altitude */
    /* Capital stars + flagship/threat pips + galaxy labels (live, few). */
    ctx.save(); ctx.textAlign = 'center';
    for (const gal of galaxiesOf()) {
      const p = P(gal.centre.q, gal.centre.r);
      ctx.fillStyle = gal.discovered ? `hsl(${gal.hue},90%,82%)` : 'rgba(185,212,232,.75)';
      ctx.font = `800 ${Math.max(11, size * 1.5) / cam.z}px "Segoe UI",sans-serif`;
      ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
      ctx.fillText(gal.discovered ? String(gal.name).toUpperCase() : 'UNRESOLVED GALACTIC SIGNAL', p.x, p.y - size * 5.4);
      if (gal.discovered && gal.characterLabel) {
        ctx.font = `600 ${Math.max(9, size * 1.05) / cam.z}px "Segoe UI",sans-serif`;
        ctx.fillStyle = 'rgba(185,212,232,.85)';
        ctx.fillText(String(gal.characterLabel).toUpperCase(), p.x, p.y - size * 2.0);
      }
    }
    ctx.shadowBlur = 0;
    for (const c of S.colonies || []) {
      /* 12.32.0: tier>=4 cities are glowing nodes, Planetopia a jewel,
         identifiable even at universe altitude (plan §8). */
      const tier = c.tier || 1;
      if (!c.capital && tier < 4) continue;
      const p = P(c.q, c.r), col = c.ownerPid ? pcol(c.ownerPid) : (FC[c.ownerFaction] || '#ffd166');
      const rad = Math.max(2.2, size * (tier >= 6 ? .62 : tier >= 4 ? .44 : .32));
      if (tier >= 4) { const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3.2);
        gr.addColorStop(0, tier >= 6 ? 'rgba(255,209,102,.85)' : withHexAlpha(col, 'aa'));
        gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad * 3.2, 0, 7); ctx.fill(); }
      ctx.fillStyle = tier >= 6 ? '#ffd166' : col; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2 / cam.z; ctx.stroke();
    }
    for (const f of S.fleets || []) {
      if (f.hp <= 0) continue;
      const threat = f.owner === 'leviathan' || f.type === 'leviathan';
      if (!threat && f.owner !== 'terran') continue;
      /* 12.33.0 Phase 5: universe LOD = shape-coded pip (scout needle,
         settler round, dreadnought big) + banner for flagship/threat. */
      const p = P(f.q, f.r), art = ART.unitArt(f);
      const col = threat ? '#ff3b5c' : pcol(f.playerId);
      const lod = ART.drawUnit(ctx, p.x, p.y, size * .58, art, col,
        { effPx: Math.min(7, size * cam.z), deviceScale: cam.z, angle: -Math.PI / 2 });
      ART.drawUnitBanner(ctx, p.x, p.y, lod.r, ART.unitBanner(f, art), col,
        { effPx: Math.min(7, size * cam.z), deviceScale: cam.z });
    }
    ctx.restore();
  }
  const statPool = [null, null], viewPool = [null], nebPool = [null, null], borderPool = [null, null], viewNebPool = [null], viewBorderPool = [null]; let statFlip = 0;
  function pooledCanvas(pool, i) { // 12.28.0: reuse static-layer canvases instead of allocating a fullscreen canvas per rebuild (GC churn on 1GB projector)
    let c = pool[i];
    if (!c) { c = document.createElement('canvas'); pool[i] = c; }
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!g.__glowChoked) { g.__glowChoked = true; const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
      if (d && d.set) Object.defineProperty(g, 'shadowBlur', { configurable: true, get() { return d.get.call(g); }, set(v) { d.set.call(g, (Number(v) || 0) * Q().glow); } }); }
    return [c, g];
  }
  function buildStatic(viewMode) {
    /* 12.31.0 Phase 3 layered bakes (plan §4/§8): terrain bake + nebula
       drift bake + territory border bake, all pooled canvases blitted into
       the stage (labels stay live via the label manager). Breathing/drift
       are alpha/offset only at draw time; shadowBlur exists only in these
       bakes. LOW quality (layeredBake false) folds nebula+border into the
       terrain bake: one blit, no motion, projector floor stays playable. */
    const flip = viewMode ? 0 : (statFlip ^= 1);
    const [c, g] = viewMode ? pooledCanvas(viewPool, 0) : pooledCanvas(statPool, flip); g.lineJoin = 'round';
    const layered = !!(typeof Q === 'function' && Q().layeredBake);
    const [nebC, ng0] = layered ? (viewMode ? pooledCanvas(viewNebPool, 0) : pooledCanvas(nebPool, flip)) : [null, g];
    const [borC, bg0] = layered ? (viewMode ? pooledCanvas(viewBorderPool, 0) : pooledCanvas(borderPool, flip)) : [null, g];
    const ng = ng0, bg = bg0; ng.lineJoin = 'round'; bg.lineJoin = 'round'; bg.lineCap = 'round';
    const effPx = size * cam.z, hexAlpha = ART.hexLineAlpha(effPx);
    const capitalKeys = new Set((S.colonies || []).filter(cc => cc.capital).map(cc => SFx.key(cc.q, cc.r)));
    let offscreen = () => false;
    if (viewMode) { // 12.16.1: re-render the visible terrain at the current zoom so it stays sharp instead of stretching a whole-map bitmap
      const mcv = mapCenter();
      for (const gg of [g, ng, bg]) { if (gg === g || layered) { gg.translate(mcv.x, mcv.y); gg.scale(cam.z, cam.z); gg.translate(-cam.x, -cam.y); guardWidth(gg, () => Math.min(cam.z, 2.2) / cam.z); } }
      const pad = size * 2.4 * cam.z; offscreen = p => { const sx = mcv.x + (p.x - cam.x) * cam.z, sy = mcv.y + (p.y - cam.y) * cam.z; return sx < -pad || sx > W + pad || sy < -pad || sy > H + pad; };
    }
    const seenFrac = (q, r) => SFx.DIRS.reduce((n, d) => n + (vis.has(SFx.key(q + d[0], r + d[1])) ? 1 : 0), 0) / 6;
    for (const tl of SFx.allTiles()) {
      const k = SFx.key(tl.q, tl.r), t = S.tiles[k], p = P(tl.q, tl.r), seen = vis.has(k);
      if (offscreen(p)) continue;
      hexPath(g, p.x, p.y, size * .985);
      /* 12.37.0 fog (Karl): black space with stars. Anything not
         currently visible — unexplored or explored-but-dark — bakes as
         opaque black with deterministic stars: no galaxy silhouette,
         no grey/green wash, no terrain or territory through fog. */
      if (!seen) {
        g.fillStyle = '#000308'; g.fill();
        for (let i = 0; i < 3; i++) {
          const a = hash(tl.q + i * 7, tl.r - i * 3) * 6.28, d = size * .62 * hash(tl.r + i, tl.q - i);
          g.globalAlpha = .35 + .6 * hash(tl.q - i, tl.r + i * 5);
          g.fillStyle = i ? '#dcecff' : '#9deaff';
          const z = Math.max(1, size * .045);
          g.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, z, z);
        }
        g.globalAlpha = 1;
        continue;
      }
      if (!t) continue;
      if (t.deepVoid) {
        /* Deep void treatment: near-black, sparse cold stars, no hex line;
           rim shoals lift slightly so a crossing can stage (plan §8). */
        g.fillStyle = t.shoal != null ? 'rgba(16,34,58,.66)' : 'rgba(1,3,9,.94)'; g.fill();
        const vs = ART.voidStar(tl.q, tl.r);
        if (vs) { g.fillStyle = `rgba(190,220,255,${vs.alpha})`; g.fillRect(p.x + vs.dx * size, p.y + vs.dy * size, Math.max(1, vs.rad * size * 2), Math.max(1, vs.rad * size * 2)); }
        if (t.t !== 'nebula' && t.t !== 'asteroid') continue;
      }
      const fill = ART.TILE_FILL[t.t] || ART.TILE_FILL.void;
      g.fillStyle = fill; g.fill();
      const galTint = t.gal != null && t.gal >= 0 ? galaxyById(t.gal) : null;
      if (galTint) { g.fillStyle = `hsla(${galTint.hue},80%,55%,.07)`; g.fill(); }
      if (t.t === 'nebula') {
        /* Nebula clusters bleed across hex edges (no per-hex clip) into the
           drift bake; hue follows the galaxy, wisps are baked glow only. */
        const hue = galTint ? galTint.hue : 285;
        for (const puff of ART.nebulaPuffs(tl.q, tl.r, hue, Q().nebulaPuffs)) {
          const cx = p.x + puff.dx * size, cy = p.y + puff.dy * size;
          const gr = ng.createRadialGradient(cx, cy, 0, cx, cy, size * puff.rad);
          gr.addColorStop(0, puff.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
          ng.fillStyle = gr; ng.beginPath(); ng.arc(cx, cy, size * puff.rad, 0, 7); ng.fill();
        }
        if (Q().fancy) for (let i = 0; i < 2; i++) { const yy = p.y - size * .3 + i * size * .55, sway = (hash(tl.q + i, tl.r) - .5) * size * .8; ng.beginPath(); ng.moveTo(p.x - size * 1.05, yy + sway); ng.bezierCurveTo(p.x - size * .35, yy - size * .26, p.x + size * .3, yy + size * .24, p.x + size * 1.05, yy - sway); ng.strokeStyle = ART.galaxyTint(hue).rgba2(.2); ng.lineWidth = Math.max(1, size * .035); ng.shadowColor = ART.galaxyTint(hue).css; ng.shadowBlur = size * .18; ng.stroke(); ng.shadowBlur = 0; }
      }
      if (t.cityBuilding) { /* 12.32.0 Phase 4: district silhouette per building type, baked static (plan §8) */
        const id = t.cityBuilding.buildingId, col = ART.BUILDING[id] || '#8fc8d9';
        g.save(); hexPath(g, p.x, p.y, size * .94); g.fillStyle = col + '30'; g.fill();
        g.strokeStyle = col; g.lineWidth = Math.max(1.6, size * .05); g.stroke(); g.restore();
        ART.drawDistrict(g, p.x, p.y, size, id, { level: t.cityBuilding.level || 1, seedQ: tl.q, seedR: tl.r, glow: Q().fancy });
      }
      if(t.structure){g.save();g.fillStyle=t.structure.id==='extractor'?'#ffd166':'#8df5b7';g.strokeStyle='#071522';g.lineWidth=1;g.font=`900 ${Math.max(9,size*.4)}px sans-serif`;g.textAlign='center';g.fillText(t.structure.id==='extractor'?'⛏':'⬡',p.x+size*.36,p.y-size*.34);g.restore();}
      if (t.o) {
        /* Territory wash ~22% with a feathered inner step; capital brighter. */
        const col = territoryColor(t.o);
        g.fillStyle = col + ART.territoryWash(capitalKeys.has(k)); g.fill();
        hexPath(g, p.x, p.y, size * .8); g.fillStyle = col + '1c'; g.fill();
        hexPath(g, p.x, p.y, size * .985);
      }
      if (!t.deepVoid && hexAlpha > 0) { g.strokeStyle = `rgba(70,150,195,${hexAlpha})`; g.lineWidth = 1; hexPath(g, p.x, p.y, size * .985); g.stroke(); }
      if (t.t === 'asteroid') {
        /* Asteroid ridge belt: shaded rocks along a spine toward belt
           neighbours, drop shadow down-right, rim light on the lit side —
           reads as a mountain range channelling movement (plan §8). */
        let sx = 0, sy = 0, nb = 0;
        for (const d of SFx.DIRS) { const nt = S.tiles[SFx.key(tl.q + d[0], tl.r + d[1])]; if (nt && nt.t === 'asteroid') { const np = P(tl.q + d[0], tl.r + d[1]); sx += np.x - p.x; sy += np.y - p.y; nb++; } }
        const ridge = ART.ridgeRocks(tl.q, tl.r, nb ? Math.atan2(sy, sx) : NaN, Q().ridgeRocks);
        const ca = Math.cos(ridge.angle), sa = Math.sin(ridge.angle);
        g.save(); g.translate(p.x, p.y); g.rotate(ridge.angle);
        g.strokeStyle = 'rgba(2,6,14,.55)'; g.lineWidth = size * .34; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-size * .92, size * .1); g.lineTo(size * .92, size * .1); g.stroke(); // ridge shadow band
        g.strokeStyle = 'rgba(120,140,170,.16)'; g.lineWidth = size * .3;
        g.beginPath(); g.moveTo(-size * .92, -size * .03); g.lineTo(size * .92, -size * .03); g.stroke();
        for (const rock of ridge.rocks) {
          const rx = rock.u * size, ry = rock.v * size, rad = rock.rad * size;
          g.fillStyle = `rgba(${rock.shade},${rock.shade + 12},${rock.shade + 42},.94)`;
          g.beginPath();
          for (let j = 0; j < 7; j++) { const an = j * Math.PI * 2 / 7 + rock.seed * 6.28, rr = rad * (.72 + hash(j, tl.q + tl.r) * .55); g.lineTo(rx + Math.cos(an) * rr, ry + Math.sin(an) * rr); }
          g.closePath(); g.fill();
          g.strokeStyle = 'rgba(228,242,255,.4)'; g.lineWidth = Math.max(1, size * .018);
          g.beginPath(); g.arc(rx, ry, rad * .92, -2.4, -.7); g.stroke(); // rim light
          g.fillStyle = '#0a1020aa'; g.beginPath(); g.ellipse(rx + rad * .18, ry + rad * .24, rad * .36, rad * .22, 0, 0, 7); g.fill();
        }
        g.restore(); void ca; void sa;
      }
      if (t.t === 'hole') {
        /* Black hole baked base: accretion disc + lensing ring + black core,
           so danger reads by shape at galaxy zoom; live rotation in
           drawSpecials adds motion at action zoom (reduced-motion safe). */
        const bh = ART.blackHoleArt(tl.q, tl.r);
        g.save(); g.translate(p.x, p.y);
        const halo = g.createRadialGradient(0, 0, size * .1, 0, 0, size * 1.15);
        halo.addColorStop(0, 'rgba(0,0,0,.92)'); halo.addColorStop(.45, 'rgba(120,70,255,.3)'); halo.addColorStop(1, 'rgba(120,70,255,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(0, 0, size * 1.15, 0, 7); g.fill();
        g.rotate(bh.tilt); g.scale(1, .42);
        for (const ring of bh.rings) { g.strokeStyle = `rgba(206,170,255,${ring.alpha})`; g.lineWidth = Math.max(1, size * ring.width); g.shadowColor = '#a78bfa'; g.shadowBlur = size * .12; g.beginPath(); g.arc(0, 0, size * ring.rad, ring.phase, ring.phase + ring.arc); g.stroke(); }
        g.shadowBlur = 0; g.scale(1, 1 / .42); g.rotate(-bh.tilt);
        g.strokeStyle = 'rgba(220,200,255,.55)'; g.lineWidth = Math.max(1, size * .025);
        g.beginPath(); g.arc(0, 0, size * bh.lensR, 0, 7); g.stroke(); // lensing ring
        g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, size * bh.coreR, 0, 7); g.fill();
        g.restore();
      }
      if (t.h) {
        /* Hazard storm band baked under the live symbol: tinted diagonal
           band so the hazard class reads before the glyph does. */
        const hz = ART.hazardArt(t.h);
        g.save(); hexPath(g, p.x, p.y, size * .94); g.clip();
        g.fillStyle = hz.color + '22'; g.fillRect(p.x - size, p.y - size, size * 2, size * 2);
        g.strokeStyle = hz.color + '55'; g.lineWidth = Math.max(1, size * .07);
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(p.x - size, p.y + i * size * .5 + size * .35); g.lineTo(p.x + size, p.y + i * size * .5 - size * .35); g.stroke(); }
        g.restore();
      }
      if (t.t === 'system' && t.s) {
        if (!(S.colonies.some(cc => cc.q === tl.q && cc.r === tl.r) || S.strongholds.some(ss => ss.q === tl.q && ss.r === tl.r))) {
          /* System depth: orbit rings behind + front arc, planet scaled by
             richness, drop shadow for lift. Moons animate live (drawMoons)
             on these same orbits with parallax vs terrain. */
          const depth = ART.systemDepth(tl.q, tl.r, t.r, t.s.k), cy = p.y - size * .05;
          g.save();
          g.fillStyle = 'rgba(2,6,14,.5)'; g.beginPath(); g.ellipse(p.x + size * .06, cy + size * .3 * depth.planetScale, size * .3 * depth.planetScale, size * .1, 0, 0, 7); g.fill();
          for (const orb of depth.orbits) { g.strokeStyle = 'rgba(142,210,255,.3)'; g.lineWidth = 1; g.setLineDash([size * .07, size * .07]); g.beginPath(); g.ellipse(p.x, cy, size * orb.rx, size * orb.ry, orb.tilt, 0, 7); g.stroke(); }
          g.setLineDash([]); g.restore();
          planet(g, p.x, cy, size * .3 * depth.planetScale, t.s.k, hash(tl.q, tl.r) * 6);
          g.save(); g.strokeStyle = 'rgba(190,230,255,.4)'; g.lineWidth = 1;
          for (const orb of depth.orbits) { g.beginPath(); g.ellipse(p.x, cy, size * orb.rx, size * orb.ry, orb.tilt, .15, Math.PI - .15); g.stroke(); }
          g.restore();
          // system names are placed live by the label manager (priority + collision), never baked into the bitmap
        }
      }
      if(t.refugee){g.fillStyle='#ffd166';g.font=`900 ${Math.max(8,size*.48)}px sans-serif`;g.textAlign='center';g.fillText('⚑',p.x,p.y-size*.48)}if(t.rush){g.strokeStyle='#ffd166';g.lineWidth=1.5;g.beginPath();g.arc(p.x,p.y,size*.36,0,7);g.stroke()}if(t.mine){g.fillStyle='#ffd166';g.font=`900 ${Math.max(8,size*.42)}px sans-serif`;g.textAlign='center';g.fillText('⛏',p.x+size*.28,p.y-size*.28)}if(t.defense){g.fillStyle='#8df5b7';g.font=`900 ${Math.max(8,size*.44)}px sans-serif`;g.textAlign='center';g.fillText('▦',p.x-size*.28,p.y-size*.28)}
    }
    /* 12.32.0 Phase 4 city sprawl bake: seeded filler districts + static
       light field spreading to neighbouring hexes as tier rises, from real
       buildingSites (district silhouettes baked per-tile above). Static =
       baked here; only twinkle/traffic are live in drawColony, quality-
       gated. Fog-gated per cell so sprawl never leaks through fog. */
    for (const c of S.colonies || []) {
      const cp = P(c.q, c.r); if (offscreen(cp)) continue;
      const owner = S.players.find(pl => pl.id === c.ownerPid);
      const ccol = owner ? PCOL[owner.color] : (FC[c.ownerFaction] || '#63eaff');
      const sp = ART.sprawlCells(c);
      for (const cell of sp.filler) {
        if (!vis.has(SFx.key(cell.q, cell.r))) continue;
        const fp = P(cell.q, cell.r); if (offscreen(fp)) continue;
        ART.drawDistrict(g, fp.x, fp.y, size * .82, cell.id,
          { alpha: cell.alpha, seedQ: cell.q, seedR: cell.r });
      }
      if (vis.has(SFx.key(c.q, c.r))) {
        const baked = Math.round(sp.art.lightCount * (Q().fancy ? .7 : .45));
        for (const lt of ART.cityLights(c, baked)) {
          g.globalAlpha = lt.alpha * .8;
          g.fillStyle = lt.warm ? '#ffd9a0' : '#cfeaff';
          g.fillRect(cp.x + lt.dx * size, cp.y + lt.dy * size,
            Math.max(1, lt.rad * size * 2), Math.max(1, lt.rad * size * 2));
        }
        g.globalAlpha = 1;
        /* connecting light lanes centre -> real district sites */
        g.strokeStyle = ccol + '55'; g.lineWidth = Math.max(1, size * .035);
        for (const site of sp.sites) {
          const spp = P(site.q, site.r);
          g.beginPath(); g.moveTo(cp.x, cp.y + size * .3);
          g.quadraticCurveTo((cp.x + spp.x) / 2, (cp.y + spp.y) / 2 + size * .22, spp.x, spp.y + size * .3); g.stroke();
        }
      }
    }
    /* Territory soft glowing border, baked into its own layer: wide soft
       pass (baked shadowBlur) + bright core, rounded joins; contested
       edges get a clash tint. Breathing is draw-time alpha only. */
    for (const k in S.tiles) {
      const t = S.tiles[k]; if (!t.o || !vis.has(k)) continue; const { q, r } = SFx.parse(k), p = P(q, r), col = territoryColor(t.o) || '#fff';
      if (offscreen(p)) continue;
      for (let i = 0; i < 6; i++) {
        const d = SFx.DIRS[i], nt = S.tiles[SFx.key(q + d[0], r + d[1])]; if (nt && nt.o === t.o) continue;
        const contested = !!(nt && nt.o && nt.o !== t.o);
        const [a, b] = EDGE[i], A = Math.PI / 180 * (60 * a - 30), B = Math.PI / 180 * (60 * b - 30), s = size * .985;
        const x1 = p.x + s * Math.cos(A), y1 = p.y + s * Math.sin(A), x2 = p.x + s * Math.cos(B), y2 = p.y + s * Math.sin(B);
        bg.globalAlpha = .34; bg.strokeStyle = col; bg.lineWidth = Math.max(3, size * .16); bg.shadowColor = col; bg.shadowBlur = 8;
        bg.beginPath(); bg.moveTo(x1, y1); bg.lineTo(x2, y2); bg.stroke(); bg.shadowBlur = 0;
        bg.globalAlpha = capitalKeys.has(k) ? 1 : .92; bg.lineWidth = Math.max(1.6, size * .07);
        bg.beginPath(); bg.moveTo(x1, y1); bg.lineTo(x2, y2); bg.stroke();
        if (contested) { bg.globalAlpha = .85; bg.strokeStyle = '#ffffff'; bg.lineWidth = Math.max(1, size * .035); bg.setLineDash([size * .12, size * .1]); bg.beginPath(); bg.moveTo(x1, y1); bg.lineTo(x2, y2); bg.stroke(); bg.setLineDash([]); }
        bg.globalAlpha = 1;
      }
    }
    if (viewMode) { statView = c; statViewNeb = nebC; statViewBorder = borC; statViewKey = viewKeyNow(); statViewCam = { x: cam.x, y: cam.y, z: cam.z }; return; }
    const tc = Object.keys(S.tiles).length;
    statOld = stat; statOldNeb = statNeb; statOldBorder = statBorder;
    stat = c; statNeb = nebC; statBorder = borC;
    statFade = (statOld && tc !== lastTileCount) ? 0 : 1; lastTileCount = tc;
  }


  /* ───────── entity drawing ───────── */
  const pcol = id => { const p = S && S.players.find(x => x.id === id); return PCOL[p ? p.color : 0]; };
  const withHexAlpha = ART.withHexAlpha;
  const territoryColor = id => id && id.startsWith('player:') ? pcol(id.slice(7)) : (FC[id] || '#fff');
  function glowDot(x, y, r, col, a = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, withHexAlpha(col, 'ff')); g.addColorStop(1, withHexAlpha(col, '00')); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  function poly(pts, r) { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0] * r, p[1] * r)); ctx.closePath(); }
  /* 12.33.0 Phase 5 unit silhouettes & banners: shared art.js path
     table (scout needle / settler ark / angular warship / massive
     dreadnought / jagged raider / organic monster, faction grammar),
     baked into a sprite atlas per class x owner-colour. Atlas bakes
     lazily on first sight and is dropped on quality/palette change
     (applyPrefs), so per-frame cost is drawImage + banner only:
     no path construction, no per-unit shadowBlur on the live layer
     (glow is baked into the sprite, LOW bakes without it). Minimum
     couch size ~14 device px at galaxy zoom; below 8px hexes the
     shape-coded LOD pip stands in. Colour-blind palette swaps PCOL,
     which changes atlas keys, and banner/pip shapes carry identity
     without colour. */
  let unitAtlas = null, unitAtlasKey = '';
  function getUnitAtlas() {
    const key = qLevel + '|' + pref.pal;
    if (!unitAtlas || key !== unitAtlasKey) {
      unitAtlasKey = key;
      unitAtlas = ART.createUnitAtlas((w, h) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
      }, { cell: Q().atlasCell || 128, glow: !!Q().unitGlow });
    }
    return unitAtlas;
  }
  function drawUnitModel(f, a, x, y, col) {
    const art = ART.unitArt(f);
    const eff = size * cam.z;
    const baseR = size * (art.id === 'leviathan' ? .92 : .58);
    if (Q().fancy && eff >= 8 && (art.flagship || art.id === 'leviathan'))
      glowDot(x, y, baseR * art.scale * 2, col, .3);
    const lod = ART.drawUnit(ctx, x, y, baseR, art, col, {
      atlas: getUnitAtlas(), angle: a.ang, effPx: eff, deviceScale: cam.z,
      alpha: f.cloak ? .35 : 1, detail: eff >= 10,
      flame: Q().fancy && !art.ground, time: T, reduced: REDUCED });
    return { art, lod };
  }
  function drawFleet(f, a) {
    if (a.hidden) return;
    const p = P(a.q, a.r), x = p.x, y = p.y - Math.sin(T * 2 + a.q) * size * .04;
    if (f.hp != null && Number.isFinite(Number(f.hp)) && f.hp <= 0) { ctx.save(); ctx.strokeStyle = '#9aabba'; ctx.fillStyle = '#182838'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x,y,size*.25,0,7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x-size*.16,y-size*.16); ctx.lineTo(x+size*.16,y+size*.16); ctx.moveTo(x+size*.16,y-size*.16); ctx.lineTo(x-size*.16,y+size*.16); ctx.stroke(); ctx.restore(); return; }
    const player = f.owner === 'terran', col = player ? pcol(f.playerId) : (FC[f.owner] || '#ff647f');
    if (player && f.relics && f.relics.length) { ctx.save(); ctx.translate(x, y); for (let i = 0; i < f.relics.length; i++) { const id = f.relics[i], relicCol = id === 'blackhole_shield' ? '#a78bfa' : id === 'precursor_lance' ? '#d36bff' : '#63eaff'; ctx.strokeStyle = relicCol; ctx.lineWidth = id === 'blackhole_shield' ? 2.4 : 1.3; ctx.globalAlpha = .7 + .25 * Math.sin(T * 3 + i); ctx.shadowColor = relicCol; ctx.shadowBlur = id === 'blackhole_shield' ? 16 : 8; ctx.beginPath(); ctx.ellipse(0, 0, size * (.8 + i * .13), size * (.38 + i * .08), T * (.2 + i * .08), T + i * 2.1, T + i * 2.1 + 4.2); ctx.stroke(); } ctx.restore(); }
    const { art, lod } = drawUnitModel(f, a, x, y, col);
    if (f.infected) { /* 12.35.0 spore infection: green growth ring + glyph */
      ctx.save(); ctx.strokeStyle = '#5ee8a0'; ctx.lineWidth = 2.4; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(x, y, size * .8, T * 1.5, T * 1.5 + 5.2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `${Math.max(10, size * .5)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#9be15d'; ctx.fillText('✿', x + size * .62, y - size * .55); ctx.restore(); }
    if(f.fort>=3){ctx.save();ctx.strokeStyle='#8df5b7';ctx.lineWidth=2.5;ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(x,y,size*.92,0,7);ctx.stroke();ctx.restore();}
    if (f.stun) { ctx.strokeStyle = '#ffe36a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size * .7, T * 6, T * 6 + 4); ctx.stroke(); }
    /* 12.33.0 banner: owner-colour pennant (shape-coded player/hostile/
       neutral/flagship) + role glyph + HP/shield on the pennant edge +
       status pips. Replaces the old floating HP/shield bars. */
    const pl0 = player ? S.players.find(z => z.id === f.playerId) : null;
    const banner = ART.unitBanner(f, art, { ready: !!(pl0 && pl0.ready) });
    ART.drawUnitBanner(ctx, x, y, lod.r, banner, col,
      { effPx: size * cam.z, deviceScale: cam.z, alpha: f.cloak ? .5 : 1 });
    const by = y - lod.r - 24 / cam.z;
    if (f.nem) { ctx.save(); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.shadowColor = '#ff3b5c'; ctx.shadowBlur = 16; ctx.globalAlpha = .7 + .3 * Math.sin(T * 5); ctx.beginPath(); ctx.arc(x, y, size * .85, 0, 7); ctx.stroke(); ctx.restore(); ctx.font = `${size * .6}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.fillText('☠', x, by - size * .15); ctx.font = `900 ${Math.max(9, size * .3)}px "Segoe UI",sans-serif`; ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#000'; ctx.shadowBlur = 5; label(`★${f.nem.rank} ${f.name.toUpperCase()}`, x, y, { px: 11, off: Math.max(16, size * cam.z * 1.05 + 4), pri: 6, minEff: 10, color: '#ffd166', weight: 900 }); ctx.shadowBlur = 0; }
    if (player) { const pl = S.players.find(z => z.id === f.playerId); label((pl && pl.ready ? '✓ ' : '') + f.name.toUpperCase(), x, y, { px: 11, off: Math.max(15, size * cam.z * .98 + 4), pri: Math.max(banner.priority, pl && pl.fleetId === f.id ? 5 : 4), minEff: 12, color: col, weight: 800 }); }
    else if (f.type === 'leviathan') { ctx.font = `900 ${size * .42}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ff9aa9'; ctx.fillText('VOID LEVIATHAN', x, y + size * 2.3); }
  }
  function drawColony(c, alpha = 1) {
    /* 12.32.0 Phase 4 cities sprawl: tier 1-6 core (station ring -> dome
       cluster -> skyline + orbital rings -> beacon spire -> Planetopia
       jewel) from shared art.js; district silhouettes + sprawl filler +
       static light field are baked in buildStatic. Live here only:
       twinkling lights + traffic specks, quality-gated (LOW: few lights,
       no traffic; reduced motion: parked/steady). City banner = name +
       tier pips + production via the label manager (collision-safe,
       couch-readable at galaxy zoom); HP bar only when damaged or at
       action zoom, queue bar only while building (less clutter, §8). */
    const p = P(c.q, c.r), x = p.x, y = p.y, s = size, owner = S.players.find(pl => pl.id === c.ownerPid), col = owner ? PCOL[owner.color] : (FC[c.ownerFaction] || '#63eaff');
    const eff = s * cam.z, tier = c.tier || 1;
    ctx.save(); ctx.globalAlpha = alpha;
    glowDot(x, y, s * (1.2 + tier * .22), col, .3 + (REDUCED ? 0 : .08 * Math.sin(T * 2 + c.q)));
    ART.drawCityCore(ctx, x, y, s, c, { color: col, capital: !!c.capital, time: T, reduced: REDUCED, fancy: Q().fancy, alpha, effPx: eff });
    /* owner ring keeps ownership colour language at every tier */
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.4, s * .05);
    if (Q().fancy) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
    ctx.beginPath(); ctx.arc(x, y, s * .78, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
    /* live twinkle subset of the light field (baked field is in static) */
    const liveLights = ART.cityLights(c, Q().cityLights);
    for (const lt of liveLights) {
      const tw = REDUCED || !Q().fancy ? .8 : .55 + .45 * Math.sin(T * 2.4 + lt.phase);
      ctx.globalAlpha = alpha * lt.alpha * tw;
      ctx.fillStyle = lt.warm ? '#ffe2b0' : '#dff4ff';
      ctx.fillRect(x + lt.dx * s, y + lt.dy * s, Math.max(1, lt.rad * s * 2), Math.max(1, lt.rad * s * 2));
    }
    ctx.globalAlpha = alpha;
    /* traffic specks on orbital lanes, MEDIUM/HIGH only */
    if (Q().cityTraffic > 0 && eff >= 8) {
      for (const sp of ART.trafficSpecks(c, Q().cityTraffic, T, REDUCED)) {
        ctx.fillStyle = sp.warm ? '#ffd9a0' : '#cfeaff';
        ctx.beginPath(); ctx.arc(x + sp.dx * s, y + sp.dy * s, Math.max(1, sp.rad * s), 0, 7); ctx.fill();
      }
    }
    (c.relics || []).forEach((id, i) => { const rc = id === 'bastion_heart' ? '#ffd166' : '#6cf0bc'; ctx.strokeStyle = rc; ctx.lineWidth = 2.3; ctx.shadowColor = rc; ctx.shadowBlur = Q().fancy ? 12 : 0; ctx.globalAlpha = alpha * (REDUCED ? .9 : .8 + .2 * Math.sin(T * 3 + i)); ctx.beginPath(); ctx.arc(x, y, s * (1.08 + i * .13), REDUCED ? i : T * (i % 2 ? -.4 : .4), (REDUCED ? i : T * (i % 2 ? -.4 : .4)) + 4.7); ctx.stroke(); ctx.globalAlpha = alpha; ctx.shadowBlur = 0; });
    if (c.wonders && c.wonders.length) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = Q().fancy ? 14 : 0; const wa = REDUCED ? .7 : T * .7; ctx.beginPath(); ctx.arc(x, y, s * .98, wa, wa + 2.2); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, s * .98, wa + 3.14, wa + 5.3); ctx.stroke(); ctx.shadowBlur = 0; ctx.fillStyle = '#ffd166'; ctx.font = `${s * .6}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('♛', x + s * .72, y - s * .5); if (!REDUCED && Q().fancy && Math.random() < .05) burst(x + (Math.random() - .5) * s * 1.2, y - s * .2, '#ffd166', 1, 20, .9, 1.6); }
    const pct = Math.max(0, c.hp / Math.max(1, c.maxHp));
    if (pct < 1 || eff >= 18) { const bw = s * 1.5; ctx.fillStyle = '#000a'; ctx.fillRect(x - bw / 2 - 1, y - s * 1.05, bw + 2, 5); ctx.fillStyle = pct < .35 ? '#ff647f' : '#6cf0bc'; ctx.fillRect(x - bw / 2, y - s * 1.05 + 1, bw * pct, 3); }
    if (eff >= 14 && c.queue && c.queue.length) { const q = c.queue[0], qp = Math.max(0, Math.min(1, (q.progress || 0) / Math.max(1, q.required || 1))), pw = s * 2.15, py = y - s * 1.55; ctx.fillStyle = '#020914dd'; ctx.fillRect(x - pw / 2 - 3, py - 3, pw + 6, 12); label(`${String(q.name || 'CONSTRUCTION').toUpperCase()} · ${Math.round(qp * 100)}%`, x, py, { px: 10, off: -5, pri: 3, minEff: 16, color: '#f2fbff', weight: 800 }); ctx.fillStyle = '#15283a'; ctx.fillRect(x - pw / 2, py, pw, 6); ctx.fillStyle = '#ffc66d'; ctx.fillRect(x - pw / 2, py, pw * qp, 6); ctx.strokeStyle = '#ffe4a6'; ctx.lineWidth = 1; ctx.strokeRect(x - pw / 2, py, pw, 6); }
    /* city banner: name + tier pips + production (§8) */
    const banner = ART.cityBanner(c);
    label(banner.text, x, y, { px: 11, off: Math.max(24, s * cam.z * 1.55 + 6), pri: c.capital ? 9 : 7, minEff: 9, color: '#e9fbff', weight: 800 }); /* 12.36.0: banner sat on the flagship label's row and lost the collision — city names vanished (pre-existing Phase 4 regression, caught relanding) */
    if (owner && c.capital) label(owner.name.toUpperCase(), x, y, { px: 12, off: -Math.max(20, s * cam.z + 10), pri: 8, minEff: 0, color: col, weight: 900 });
    ctx.restore();
  }
  function drawStronghold(sh, alpha = 1) {
    const p = P(sh.q, sh.r), x = p.x, y = p.y, s = size, col = FC[sh.faction], seen = sh.seen !== false;
    ctx.save(); ctx.globalAlpha = alpha * (seen ? 1 : .6); glowDot(x, y, s * 1.8, col, .4 + .15 * Math.sin(T * 2.5 + sh.q));
    ctx.translate(x, y); ctx.fillStyle = col + 'cc'; ctx.strokeStyle = '#fff8'; ctx.lineWidth = 1.2; ctx.shadowColor = col; ctx.shadowBlur = 14;
    if (sh.faction === 'choir') { ctx.beginPath(); for (let i = 0; i < 16; i++) { const rr = (i % 2 ? .42 : .9) * s * (1 + .08 * Math.sin(T * 3 + i)); ctx.lineTo(Math.cos(i * .3927 + T * .1) * rr, Math.sin(i * .3927 + T * .1) * rr); } ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke(); ctx.fillStyle = '#2a0838'; ctx.beginPath(); ctx.arc(0, 0, s * .22, 0, 7); ctx.fill(); }
    else if (sh.faction === 'syndicate') { ctx.beginPath(); for (let i = 0; i < 8; i++) ctx.lineTo(Math.cos(i * .7854 + .39) * s * .8, Math.sin(i * .7854 + .39) * s * .8); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke(); ctx.fillStyle = '#2b1204'; ctx.fillRect(-s * .35, -s * .1, s * .7, s * .2); ctx.fillStyle = '#ffe0b0'; for (let i = 0; i < 3; i++) ctx.fillRect(-s * .3 + i * s * .25, -s * .04, 3, 3); }
    else if (sh.faction === 'mycelial') { /* 12.35.0 grove/node: petal ring + root tendrils */
      for (let i = 0; i < 7; i++) { const a = i * .8976 + T * .12; ctx.beginPath(); ctx.ellipse(Math.cos(a) * s * .52, Math.sin(a) * s * .52, s * .34, s * .16, a, 0, 7); ctx.fill(); }
      ctx.shadowBlur = 0; ctx.strokeStyle = col; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a) * s * .7, Math.sin(a) * s * .7, Math.cos(a + .5) * s * 1.02, Math.sin(a + .5) * s * 1.02); ctx.stroke(); }
      ctx.fillStyle = '#06281a'; ctx.beginPath(); ctx.arc(0, 0, s * .24, 0, 7); ctx.fill(); }
    else if (sh.faction === 'forge') { /* 12.35.0 anvil-forge: slab + chimney stacks */
      ctx.beginPath(); ctx.moveTo(-s * .8, s * .55); ctx.lineTo(-s * .8, -s * .15); ctx.lineTo(-s * .35, -s * .15); ctx.lineTo(-s * .35, -s * .75); ctx.lineTo(-s * .05, -s * .75); ctx.lineTo(-s * .05, -s * .3); ctx.lineTo(s * .45, -s * .3); ctx.lineTo(s * .45, -s * .6); ctx.lineTo(s * .7, -s * .6); ctx.lineTo(s * .7, s * .55); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
      ctx.fillStyle = '#2b1503'; ctx.fillRect(-s * .55, s * .05, s * 1.05, s * .16);
      ctx.fillStyle = '#ffe6bf'; ctx.beginPath(); ctx.arc(0, s * .34, s * .13, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos(i * 1.0472) * s * .75, Math.sin(i * 1.0472) * s * .75); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, s * .95, T, T + 2.4); ctx.stroke(); ctx.fillStyle = '#05261a'; ctx.beginPath(); ctx.arc(0, 0, s * .22, 0, 7); ctx.fill(); }
    ctx.restore(); ctx.save(); ctx.globalAlpha = alpha;
    label(sh.name.toUpperCase(), x, y, { px: 11, off: Math.max(16, s * cam.z * 1.12 + 4), pri: 5, minEff: 10, color: col, weight: 800 });
    if (seen && sh.hp != null) { const bw = s * 1.4, pct = Math.max(0, sh.hp / sh.maxHp); ctx.fillStyle = '#000a'; ctx.fillRect(x - bw / 2 - 1, y - s * 1.05, bw + 2, 5); ctx.fillStyle = col; ctx.fillRect(x - bw / 2, y - s * 1.05 + 1, bw * pct, 3); }
    ctx.restore();
  }
  function drawMoons() {
    /* 12.31.0 system depth live layer: 1-2 orbiting moons/planets on the
       baked orbit rings, slight parallax against terrain during camera
       drift; reduced motion freezes the orbit, LOW keeps one moon. */
    const mc = mapCenter(), tt = REDUCED ? 0 : T;
    sysTiles.filter(t => vis.has(SFx.key(t.q, t.r))).forEach(t => {
      if (S.colonies.some(c => c.q === t.q && c.r === t.r) || S.strongholds.some(z => z.q === t.q && z.r === t.r)) return;
      const p = P(t.q, t.r), depth = ART.systemDepth(t.q, t.r, t.rich, t.kind);
      const px = Q().fancy ? Math.max(-6, Math.min(6, -(cam.x - mc.x) * depth.parallax)) / cam.z : 0;
      const py = Q().fancy ? Math.max(-4, Math.min(4, -(cam.y - mc.y) * depth.parallax)) / cam.z : 0;
      depth.orbits.slice(0, Q().moons).forEach((orb, i) => {
        const a = tt * orb.speed + orb.phase;
        const ex = Math.cos(a) * size * orb.rx, ey = Math.sin(a) * size * orb.ry;
        const ca = Math.cos(orb.tilt), sa = Math.sin(orb.tilt);
        ctx.fillStyle = i ? 'rgba(190,220,255,.8)' : 'rgba(230,240,255,.9)';
        ctx.beginPath(); ctx.arc(p.x + px + ex * ca - ey * sa, p.y - size * .05 + py + ex * sa + ey * ca, Math.max(1, size * orb.moonR), 0, 7); ctx.fill();
      });
    });
  }
  function drawRadar() { if (!ctx.createConicGradient) return; const mc = mapCenter(), R = Math.max(W, H) * .6, g = ctx.createConicGradient(T * .5, mc.x, mc.y); g.addColorStop(0, 'rgba(99,234,255,0)'); g.addColorStop(.9, 'rgba(99,234,255,0)'); g.addColorStop(1, 'rgba(99,234,255,.075)'); ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mc.x, mc.y, R, 0, 7); ctx.fill(); ctx.restore(); }
  function drawComets(dt) {
    if (T > nextComet) { nextComet = T + 14 + Math.random() * 16; comets.push({ x: -60, y: Math.random() * H * .6, vx: 600 + Math.random() * 300, vy: 90 + Math.random() * 200 }); }
    for (let i = comets.length - 1; i >= 0; i--) { const c = comets[i]; c.x += c.vx * dt; c.y += c.vy * dt; if (c.x > W + 200 || c.y > H + 200) { comets.splice(i, 1); continue; } const n = Math.hypot(c.vx, c.vy), tx = c.x - c.vx / n * 150, ty = c.y - c.vy / n * 150, g = ctx.createLinearGradient(c.x, c.y, tx, ty); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(120,200,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(tx, ty); ctx.stroke(); }
  }
  function drawPings() {
    for (let i = pings.length - 1; i >= 0; i--) { const pg = pings[i], age = T - pg.t; if (age > 5) { pings.splice(i, 1); continue; } const p = P(pg.q, pg.r), col = PCOL[pg.color] || '#fff', fade = Math.min(1, (5 - age) / 1.2);
      ctx.save(); ctx.globalAlpha = fade; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = col; ctx.shadowBlur = 14; for (let k = 0; k < 2; k++) { const u = (age * 1.1 + k * .5) % 1; ctx.globalAlpha = fade * (1 - u); ctx.beginPath(); ctx.arc(p.x, p.y, size * (.5 + u * 1.7), 0, 7); ctx.stroke(); }
      ctx.globalAlpha = fade; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(p.x, p.y - size * .5 - Math.abs(Math.sin(age * 5)) * 8); ctx.lineTo(p.x - size * .3, p.y - size * 1.1 - Math.abs(Math.sin(age * 5)) * 8); ctx.lineTo(p.x + size * .3, p.y - size * 1.1 - Math.abs(Math.sin(age * 5)) * 8); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.font = `800 ${Math.max(9, size * .3)}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillText(pg.name.toUpperCase(), p.x, p.y - size * 1.25 - 10); ctx.restore(); }
  }
  function updateMood() {
    if (!window.SFX || !SFX.ready || !S) return; let m = 'calm';
    if (S.doom.spawned && !S.doom.defeated) m = 'doom';
    else if (T - lastCombat < 9 || S.fleets.some(f => f.owner !== 'terran' && f.owner !== 'helix' && f.hp > 0 && S.colonies.some(c => SFx.dist(c, f) <= 3))) m = 'combat';
    else if (S.doom.left <= 5 && !S.doom.defeated) m = 'tense';
    if (m !== lastMood) { lastMood = m; SFX.setMood(m); }
  }
  /* ───────── narrator voice + subtitles ───────── */
  const sp = { q: [], busy: false }; let voice = null;
  const VP = { narr: { pitch: .85, rate: .95 }, choir: { pitch: .35, rate: .7 }, syndicate: { pitch: .6, rate: 1.08 }, helix: { pitch: 1.6, rate: .9 }, leviathan: { pitch: .05, rate: .55 },
    /* 12.35.0 Phase 7: Concord = slow green murmur, Forge = brisk auctioneer */
    mycelial: { pitch: .5, rate: .72 }, spore: { pitch: .65, rate: .8 }, forge: { pitch: .95, rate: 1.12 }, claimjumpers: { pitch: .8, rate: 1.05 } };
  function pickVoice() { if (!window.speechSynthesis) return; const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); voice = vs.find(v => /UK English Male|Daniel|George|Arthur|Google UK/i.test(v.name)) || vs.find(v => /male/i.test(v.name)) || vs[0] || null; }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(it) { it.t0 = T; sp.q.push(it); while (sp.q.length > 3) { const i = sp.q.findIndex(x => x.src === 'faction'); sp.q.splice(i >= 0 ? i : 0, 1); } pumpSpeech(); }
  function pumpSpeech() {
    if (sp.busy || !unlocked) return; const it = sp.q[0]; if (!it) return;
    if (it.waitFx && (fxQueue.length > 2 || curFx) && T - it.t0 < 16) { setTimeout(pumpSpeech, 500); return; }
    sp.q.shift(); sp.busy = true; showSub(it); if (it.src === 'narr' && window.SFX) SFX.duck(true);
    const fin = () => { sp.busy = false; setTimeout(() => { if (!sp.busy) $('subtitle').classList.remove('on'); }, 1400); if (window.SFX) SFX.duck(false); setTimeout(pumpSpeech, 350); };
    voiceIt(it).then(fin, fin);
  }
  function showSub(it) { $('subWho').textContent = it.who || 'NARRATOR'; $('subtitle').style.setProperty('--sc', it.color || '#63eaff'); $('subText').textContent = it.text; $('subtitle').classList.add('on'); }
  function voiceIt(it) {
    return new Promise(res => {
      const dur = Math.max(6500, 4200 + String(it.text || '').split(/\s+/).length * 430); let done = false; const end = () => { if (!done) { done = true; clearTimeout(watchdog); res(); } }; const watchdog = setTimeout(end, Math.max(dur * 2, 18000));
      if (!voiceOn || ttsMode === 'off') { setTimeout(end, dur); return; }
      const native = () => { try { if (window.StarfallNative && typeof StarfallNative.speakNarration === 'function') { StarfallNative.speakNarration(it.text, it.faction || 'narr'); setTimeout(end, dur); return true; } } catch (e) {} return false; };
      const browser = () => { if (!window.speechSynthesis) { if (!native()) setTimeout(end, dur); return; } try { const u = new SpeechSynthesisUtterance(it.text), vp = VP[it.faction || 'narr'] || VP.narr; u.pitch = vp.pitch; u.rate = vp.rate; if (voice) u.voice = voice; u.onend = () => { clearTimeout(watchdog); end(); }; u.onerror = () => { if (!native()) setTimeout(end, dur); }; speechSynthesis.resume?.(); speechSynthesis.speak(u); } catch (e) { if (!native()) setTimeout(end, dur); } };
      if (ttsMode === 'native') { if (!native()) browser(); }
      else if (it.src === 'narr' && ttsMode === 'server') fetch('/api/tts?id=' + it.id).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => { const url = URL.createObjectURL(b), a = new Audio(url); a.onended = () => { URL.revokeObjectURL(url); end(); }; a.onerror = () => { URL.revokeObjectURL(url); if (!native()) browser(); }; a.play().catch(() => { URL.revokeObjectURL(url); if (!native()) browser(); }); }).catch(() => { if (!native()) browser(); });
      else browser();
    });
  }
  let subwaveSrc = '';
  function applySubwave(cfg) {
    cfg = cfg || {}; const url = String(cfg.url || ''), enabled = !!cfg.enabled && !!url, volume = Math.max(0, Math.min(1, Number(cfg.volume == null ? .7 : cfg.volume)));
    if (window.StarfallNative && typeof window.StarfallNative.configureSubwave === 'function') { window.StarfallNative.configureSubwave(url, enabled, volume); return; }
    const el = $('subwaveAudio'); if (!el) return;
    if (!enabled) { el.pause(); if (subwaveSrc) { el.removeAttribute('src'); el.load(); subwaveSrc = ''; } return; }
    if (url !== subwaveSrc) { el.pause(); el.src = url; subwaveSrc = url; }
    el.volume = volume; if (unlocked) el.play().catch(() => { /* first remote key unlocks playback in a plain browser */ });
  }
  function applyAudio(a) { voiceOn = a.voice !== false; ttsMode = a.ttsMode || 'browser'; if (window.SFX) { SFX.setVolume(a.volume == null ? .8 : a.volume); SFX.setFlags({ music: a.music !== false, sfx: a.sfx !== false }); } }
  let unlocked = false, soundPill = null;
  // 12.26.1: the blocking sound gate Karl removed (12.24.1) was also the only
  // visible way to unlock audio, so the shared view sat silent forever with no
  // hint. A small corner pill now says what to press; the map stays fully
  // visible and playable behind it, and any remote key / tap / click works.
  function ensureSoundPill() {
    if (soundPill || unlocked) return soundPill;
    try {
      const el = document.createElement('button');
      el.id = 'soundPill'; el.type = 'button';
      el.textContent = '🔊 Press OK / tap for sound';
      if (el.setAttribute) el.setAttribute('aria-label', 'Enable music and narration');
      el.style.cssText = 'position:fixed;left:4.6rem;bottom:1.2rem;z-index:30;pointer-events:auto;cursor:pointer;padding:.65rem 1.1rem;border:1px solid rgba(111,218,255,.65);border-radius:999px;background:rgba(3,13,27,.88);color:#e9f8ff;font:800 .95rem/1 system-ui,sans-serif;letter-spacing:.04em;box-shadow:0 5px 24px #000a';
      if (el.addEventListener) el.addEventListener('click', unlockAudio);
      document.body.appendChild(el);
      soundPill = el;
    } catch (_) { /* audio hint is optional; never break the picture */ }
    return soundPill;
  }
  function hideSoundPill() {
    if (soundPill) { try { soundPill.remove(); } catch (_) {} soundPill = null; }
    $('soundGate')?.classList.add('off');
  }
  function finishUnlock() {
    if (unlocked) return;
    unlocked = true;
    hideSoundPill();
    try { if (window.SFX && SFX.ready) SFX.play('ok'); } catch (_) {}
    try { applySubwave(S && S.subwave); } catch (_) {}
    if (window.speechSynthesis) {
      try { speechSynthesis.getVoices(); speechSynthesis.resume?.(); } catch (_) {}
    }
    try { pumpSpeech(); } catch (_) {}
  }
  function unlockAudio() {
    if (unlocked) return;
    // 12.27.0: inside the Android TV app the native bridge exists and the
    // WebView allows media without a gesture, so there is nothing to wait
    // for — unlock immediately (narration goes through native TTS anyway).
    // Plain browsers keep the pill + gesture path below.
    const nativeApp = !!(window.StarfallNative && typeof window.StarfallNative.speakNarration === 'function');
    // Only call it unlocked once the AudioContext is actually running (or
    // there is no audio engine to wait for). If the TV browser keeps the
    // context suspended, the pill stays up and the next gesture retries —
    // previously `unlocked` flipped first and no gesture ever retried, so
    // music and narration stayed dead for the whole session.
    let running = !window.SFX;
    try {
      if (window.SFX) {
        SFX.unlock();
        running = !SFX.ctx || SFX.ctx.state === 'running';
        if (!running && SFX.ctx.resume) {
          SFX.ctx.resume().then(() => { if (SFX.ctx.state === 'running') finishUnlock(); }).catch(() => {});
        }
      }
    } catch (err) { console.warn('STARFALL audio unavailable; continuing silently.', err); running = true; }
    if (running || nativeApp) finishUnlock();
    else ensureSoundPill();
  }
  // Narration waits for a real remote/touch/click gesture so browser autoplay
  // restrictions cannot silently discard the first spoken story beat. The map
  // remains visible behind the small persistent sound pill.
  ['keydown', 'click', 'touchstart', 'pointerdown'].forEach(e => addEventListener(e, unlockAudio, { once: false, passive: true }));
  $('enableSound')?.addEventListener('click', unlockAudio);
  if (window.StarfallNative) unlockAudio(); else ensureSoundPill();
  socket.on('surgeTick', t => { sgLive = t; renderSurge(); });
  socket.on('ping', p => { pings.push({ ...p, t: T }); const q = P(p.q, p.r); ringFx(q.x, q.y, size * 2.2, PCOL[p.color] || '#fff', 1.2, 3); snd('ping', p.q, p.r); focus(q.x, q.y, 1.3, 1.6); });

  function drawSpecials() {
    for (const k in S.tiles) {
      const t = S.tiles[k]; if (!vis.has(k)) continue; if (t.t !== 'hole' && t.t !== 'beacon' && !t.a && !t.res && !t.h && !t.special) continue;
      const { q, r } = SFx.parse(k), p = P(q, r), x = p.x, y = p.y;
      if (t.res && vis.has(k)) { const rc = { titanium: '#9ee7ff', helium: '#ffe08a', xenocrystal: '#d5a2ff', 'rare-earth': '#8fffd1' }[t.res] || '#fff'; const pulse = .7 + .3 * Math.sin(T * 3 + q); glowDot(x + size * .58, y - size * .48, size * .38, rc, pulse); ctx.fillStyle = rc; ctx.font = `900 ${Math.max(8, size * .34)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('◆', x + size * .58, y - size * .43);label(({titanium:'TI',helium:'HE',xenocrystal:'XE','rare-earth':'RE'})[t.res]||'ORE', x + size * .58, y - size * .08, { px: 9, off: 0, pri: 1, minEff: 22, color: rc, weight: 900 }); }
      if(t.special){const sc={ancient_knowledge:'#d7b7ff',quantum_spring:'#63eaff',exotic_matter:'#ffd166',gravity_well:'#a78bfa',precursor_beacon:'#9bf6ff',temporal_rift:'#ff8fb1',nanite_cloud:'#8df5b7',energy_nexus:'#ffe08a',forgotten_arsenal:'#ff9b73',bio_sanctuary:'#91e6a2',lost_colony:'#f6d6a8',dark_matter:'#c6a7ff',wormhole:'#7beaff'}[t.special.kind]||'#fff';glowDot(x-size*.48,y-size*.48,size*.26,sc,.8+.2*Math.sin(T*2+q));ctx.save();ctx.fillStyle=sc;ctx.font=`900 ${Math.max(9,size*.28)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('✦',x-size*.48,y-size*.48);ctx.restore()}
      if(t.h){const hc={ion:'#73eaff',debris:'#ffc66d',radiation:'#9df27b',shear:'#ce9bff'}[t.h]||'#ff9b73',sym={ion:'ϟ',debris:'!',radiation:'☢',shear:'↯'}[t.h]||'!';glowDot(x+size*.53,y+size*.5,size*.33,hc,.72+.28*Math.sin(T*3+q));ctx.save();ctx.translate(x+size*.53,y+size*.5);ctx.fillStyle='#07101be8';ctx.strokeStyle=hc;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(0,-size*.25);ctx.lineTo(size*.23,size*.2);ctx.lineTo(-size*.23,size*.2);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=hc;ctx.font=`900 ${Math.max(9,size*.28)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sym,0,0);ctx.restore()}
      if (t.t === 'hole') {
        const gr = ctx.createRadialGradient(x, y, size * .1, x, y, size * 1.2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.4, 'rgba(120,70,255,.35)'); gr.addColorStop(1, 'rgba(120,70,255,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, size * 1.2, 0, 7); ctx.fill();
        // 12.31.1: comment must not share the line with the loop/restore —
        // in 12.31.0 it ate both, so every black hole permanently rotated
        // and squashed the stage transform (labels overlapped, map skewed).
        ctx.save(); ctx.translate(x, y); ctx.rotate((REDUCED ? 0 : T * .8) + q); ctx.scale(1, .42);
        for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(${200 - i * 40},${140 + i * 30},255,${.75 - i * .2})`; ctx.lineWidth = 3 - i; ctx.beginPath(); ctx.arc(0, 0, size * (.55 + i * .16), i, i + 4.2); ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, size * .33, 0, 7); ctx.fill();
      } else if (t.t === 'beacon') {
        const urg = S.doom.spawned ? 1 : 1 - S.doom.left / Math.max(1, S.doom.turn);
        for (let i = 0; i < 3; i++) { const ph = (T * (.4 + urg * .8) + i / 3) % 1; ctx.strokeStyle = `rgba(255,70,100,${(1 - ph) * (.35 + urg * .55)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size * (.5 + ph * 2.4), 0, 7); ctx.stroke(); }
        ctx.save(); ctx.translate(x, y); ctx.rotate(-.5); ctx.fillStyle = '#5b1020'; ctx.strokeStyle = '#ff8a9b'; ctx.lineWidth = 1.5; ctx.shadowColor = '#ff3b5c'; ctx.shadowBlur = 10; poly([[1.1, 0], [.3, .3], [-.1, .22], [-.35, .6], [-.8, .3], [-.9, -.2], [-.3, -.35], [.4, -.25]], size * .55); ctx.fill(); ctx.stroke(); ctx.restore();
        ctx.font = `800 ${Math.max(9, size * 1.6) / cam.z}px "Segoe UI",sans-serif`; /* screen-constant at any zoom */ ctx.textAlign = 'center'; ctx.fillStyle = '#ffb3c0'; ctx.fillText('THE SHATTERED SIGNAL', x, y + size * .95);
      } else if (t.a) {
        const a = .6 + .4 * Math.sin(T * 3 + q * 2); glowDot(x, y, size * .8, '#ffd166', .35 * a);
        ctx.save(); ctx.translate(x, y); ctx.rotate(T); ctx.fillStyle = '#ffe9a8'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10; poly([[0, -1], [.25, -.25], [1, 0], [.25, .25], [0, 1], [-.25, .25], [-1, 0], [-.25, -.25]], size * .3 * (.8 + .2 * a)); ctx.fill(); ctx.restore();
      }
    }
  }


  /* ───────── 12.14.0 display preferences: quality, palette, text size, motion ───────── */
  const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const PCOL_STD = ART.PCOL_STD, PCOL_CB = ART.PCOL_CB; // Okabe-Ito colour-blind-safe set
  const store = { get(k, d) { try { return localStorage.getItem(k) || d; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  const pref = { gfx: store.get('sfTvGfx', 'auto'), pal: store.get('sfTvPal', 'std'), text: store.get('sfTvText', 'normal') };
  const QLV = ART.QUALITY; // §4 budgets: glow/particles/throttle/DPR per level
  // 12.28.2: auto quality starts at the device profile (Shield HIGH,
  // projector MEDIUM, browser HIGH); adaptive quality still steps it.
  const autoQ = () => window.SFDeviceProfile ? window.SFDeviceProfile.resolveQuality(pref.gfx, typeof PROFILE !== 'undefined' ? PROFILE.tier : 'browser', REDUCED) : (pref.gfx === 'low' ? 0 : pref.gfx === 'medium' ? 1 : pref.gfx === 'high' ? 2 : (REDUCED || (typeof NATIVE_TV !== 'undefined' && NATIVE_TV) ? 1 : 2));
  let qLevel = autoQ(), qGood = 0, qLastDrop = -1e9, qAcc = 0, qN = 0, qT = 0, fpsShown = 0, fpsEma = 0, chipT = 0;
  const Q = () => QLV[qLevel];
  { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur'); // one choke point throttles every glow draw
    if (d && d.set) Object.defineProperty(ctx, 'shadowBlur', { configurable: true, get() { return d.get.call(ctx); }, set(v) { d.set.call(ctx, (Number(v) || 0) * Q().glow); } }); }
  function applyPrefs() {
    const src = pref.pal === 'cb' ? PCOL_CB : PCOL_STD; src.forEach((c, i) => { PCOL[i] = c; });
    if (typeof unitAtlas !== 'undefined' && unitAtlas) unitAtlas.clear(); // 12.33.0 atlas rebakes on quality/palette change only
    document.documentElement.classList.toggle('tv-large', pref.text === 'large');
    if (typeof statDirty !== 'undefined') statDirty = true;
    if (typeof onQualityChanged === 'function') onQualityChanged();
    updateDispChip();
  }
  /* 12.29.0 Phase 1 instrumentation: fps + quality + DPR + profile +
     composited layer count + DETAIL mode, so "feels laggy/blurry" is a
     number Karl and Muse can both read (plan §4). Layers budget ≤ 3:
     backdrop (spacefx) + stage + diorama overlay. */
  function layerCount() {
    let n = 1; // stage (map + entities + labels combined)
    if (window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.ready && window.STARFALL_SPACEFX.enabled !== false) n++;
    if (window.STARFALL_3D && window.STARFALL_3D.effective) n++;
    return n;
  }
  function updateDispChip() {
    const chip = document.getElementById('dispState'); if (!chip) return;
    const detail = window.STARFALL_3D && window.STARFALL_3D.effective ? 'DIORAMA' : 'FLAT';
    chip.textContent = `${typeof PROFILE !== 'undefined' ? PROFILE.label : 'BROWSER'}  \u00b7  GRAPHICS ${pref.gfx === 'auto' ? 'AUTO \u00b7 ' : ''}${Q().name}${fpsShown ? `  \u00b7  ${fpsShown} FPS` : ''}  \u00b7  DPR ${(typeof dpr !== 'undefined' ? dpr : 1).toFixed(2)}  \u00b7  LAYERS ${layerCount()}  \u00b7  DETAIL ${detail}  \u00b7  PALETTE ${pref.pal === 'cb' ? 'COLOUR-BLIND SAFE' : 'STANDARD'}  \u00b7  TEXT ${pref.text === 'large' ? 'LARGE' : 'NORMAL'}  \u00b7  VIEW ${typeof viewMode !== 'undefined' && viewMode === 'full' ? 'FULL MAP' : typeof viewMode !== 'undefined' && viewMode === 'universe' ? 'UNIVERSE' : 'AUTO FRAME · HOME'}`;
  }
  const cyc = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
  /* 12.36.0: G/P/T/M used to change settings invisibly when the display
     panel was closed (browsertv especially). Flash the panel with the
     live chip so every keypress is visible, then auto-hide. */
  let dispFlashT = 0;
  function flashDispPanel() {
    const dp = document.getElementById('dispPanel'); if (!dp || !dp.classList) return;
    updateDispChip(); dp.classList.add('open');
    clearTimeout(dispFlashT);
    dispFlashT = setTimeout(() => dp.classList.remove('open'), 2600);
  }
  function cycleGfx() { pref.gfx = cyc(['auto', 'low', 'medium', 'high'], pref.gfx); store.set('sfTvGfx', pref.gfx); qLevel = autoQ(); qLastDrop = -1e9; qGood = 0; applyPrefs(); flashDispPanel(); }
  function cyclePal() { pref.pal = pref.pal === 'cb' ? 'std' : 'cb'; store.set('sfTvPal', pref.pal); applyPrefs(); flashDispPanel(); }
  function cycleText() { pref.text = pref.text === 'large' ? 'normal' : 'large'; store.set('sfTvText', pref.text); applyPrefs(); flashDispPanel(); }
  /** Adaptive quality: step down fast when the screen cannot hold ~38 fps, step back up slowly and never right after a drop. */
  function qualityTick(dt) {
    if (dt > 0) { fpsEma = fpsEma ? fpsEma * .95 + (1 / dt) * .05 : 1 / dt; chipT += dt;
      if (chipT >= 1) { chipT = 0; const f = Math.round(fpsEma); if (f !== fpsShown) { fpsShown = f; const p = document.getElementById('dispPanel'); if (p && p.classList && p.classList.contains('open')) updateDispChip(); } } }
    if (pref.gfx !== 'auto') return; qAcc += dt; qN++; qT += dt; if (qT < 2) return;
    const avg = qAcc / qN, fps = 1 / Math.max(.001, avg); qAcc = 0; qN = 0; qT = 0;
    if (fps < 38 && qLevel > 0) { qLevel--; qLastDrop = T; qGood = 0; applyPrefs(); }
    else if (fps > 56 && qLevel < 2 && T - qLastDrop > 60 && ++qGood >= 6 && !REDUCED) { qLevel++; qGood = 0; applyPrefs(); }
    else if (fps <= 56) qGood = 0;
  }
  let cineT = 0; function cine(sec) { if (REDUCED) return; document.body.classList.add('cine'); clearTimeout(cineT); cineT = setTimeout(() => document.body.classList.remove('cine'), sec * 1000); }
  const capitalOf = pid => { const cs = (S && S.colonies) || []; return cs.find(c => c.ownerPid === pid && c.capital) || cs.find(c => c.ownerPid === pid) || null; };


  /* ───────── 12.16.1 clarity: readable framing, crisp terrain, label manager ───────── */
  let lwF = 1, statView = null, statViewNeb = null, statViewBorder = null, statViewKey = '', statViewCam = null, lastViewBuild = -1e9, lmMc = { x: 0, y: 0 }, tourIdx = 0, tourT = 0, sysList = null, sysSig = '';
  let viewMode = store.get('sfTvView', 'auto'), homeCache = { x: 0, y: 0, z: 1.08, eff: 0 };
  const MIN_EFF = 15, MAX_EFF = 38, MARGIN_HEX = 5;
  const viewKeyNow = () => `${Math.round(cam.x * 4)}|${Math.round(cam.y * 4)}|${Math.round(cam.z * 200)}|${W}|${H}|${dpr}`;
  function guardWidth(c2, factor) { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'lineWidth'); if (d && d.set) Object.defineProperty(c2, 'lineWidth', { configurable: true, get() { return d.get.call(c2); }, set(v) { d.set.call(c2, (Number(v) || 0) * factor()); } }); }
  guardWidth(ctx, () => lwF); // strokes keep a sane pixel width however far the camera is zoomed in
  function pickDpr() { const native = window.devicePixelRatio || 1, px = Math.max(1, innerWidth * innerHeight); return Math.max(dprMin, Math.min(native, Math.sqrt(dprBudget / px))); }
  // 12.26.1: HIGH budgets enough backing pixels for native DPR 2 at 1080p CSS
  // (1920x1080x4 = 8.3M); the old 4.2M cap rendered a 4K TV at ~1.42x and
  // upscaled, which read as blur. Floor is 1.0 at every level — adaptive
  // quality sheds glow/particles first, resolution last.
  function onQualityChanged() { dprBudget = QLV[qLevel].dprBudget; dprMin = 1;
    // 12.28.0: quality now gates the big costs, not just glow/particles —
    // LOW stops the spacefx shader and the 3D overlay mesh rebuild entirely,
    // MEDIUM slows the 3D rebuild; statView throttle is per-level in frame().
    try { if (window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.setEnabled) window.STARFALL_SPACEFX.setEnabled(qLevel > 0); } catch (_) {}
    try { if (window.STARFALL_3D && window.STARFALL_3D.setQuality) window.STARFALL_3D.setQuality(qLevel, typeof PROFILE !== 'undefined' ? PROFILE.tier : 'browser'); } catch (_) {}
    // 12.28.2: native-DPR WebGL caps only on the high profile at HIGH;
    // stepping quality down sheds resolution on the GPU layers too.
    const hi = typeof PROFILE !== 'undefined' && PROFILE.tier === 'high' && qLevel === 2;
    try { if (window.STARFALL_3D && window.STARFALL_3D.setDprCap) window.STARFALL_3D.setDprCap(hi ? PROFILE.defaults.d3DprCap : 1.5); } catch (_) {}
    try { if (window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.setDprCap) window.STARFALL_SPACEFX.setDprCap(hi ? PROFILE.defaults.spacefxDprCap : 1); } catch (_) {}
    if (W) { const nd = pickDpr(); if (Math.abs(nd - dpr) > .04) layout(); } }

  /* Label manager: every label asks for a spot at a constant on-screen size; highest priority wins, overlaps are dropped. */
  const LM = { items: [] };
  const lmBegin = () => { LM.items.length = 0; };
  function label(text, x, y, o) { if (size * cam.z < (o.minEff || 0)) return; LM.items.push({ text, x, y, px: o.px || 11, off: o.off || 0, pri: o.pri || 1, color: o.color || '#fff', weight: o.weight || 700 }); }
  function lmFlush() {
    const items = LM.items.sort((a, b) => b.pri - a.pri), placed = [], cap = Math.min(QLV[qLevel].labelCap || 34, W < 900 ? 16 : W < 1400 ? 24 : 34); let n = 0; /* 12.39.0 narrow screens: fewer labels */
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.shadowColor = '#000';
    for (const it of items) {
      if (n >= cap && it.pri < 9) break;
      const sx = lmMc.x + (it.x - cam.x) * cam.z, sy = lmMc.y + (it.y - cam.y) * cam.z + it.off;
      if (sx < -80 || sx > W + 80 || sy < -20 || sy > H + 20) continue;
      ctx.font = `${it.weight} ${it.px}px "Segoe UI",sans-serif`; const w = ctx.measureText(it.text).width + 8;
      /* 12.39.0 stagger before dropping: try rows above/below so fleet labels separate instead of vanishing/overlapping */
      let rc = null, dy = 0;
      for (const cand of [0, -15, 15, -30, 30]) { const r2 = { l: sx - w / 2, r: sx + w / 2, t: sy + cand - it.px - 1, b: sy + cand + 4 };
        if (!placed.some(p => r2.l < p.r && r2.r > p.l && r2.t < p.b && r2.b > p.t)) { rc = r2; dy = cand; break; } }
      if (!rc) continue;
      placed.push(rc); n++;
      ctx.font = `${it.weight} ${it.px / cam.z}px "Segoe UI",sans-serif`; ctx.fillStyle = it.color; ctx.shadowBlur = 4; ctx.fillText(it.text, it.x, it.y + (it.off + dy) / cam.z);
    }
    ctx.restore(); LM.items.length = 0;
  }
  function queueSystemLabels() {
    if (size * cam.z < 17) return;
    const sig = S.turn + '|' + vis.size; if (!sysList || sig !== sysSig) { sysSig = sig; sysList = []; for (const k in S.tiles) { const t = S.tiles[k]; if (!t.s || t.s.k === 'beacon' || !t.s.n) continue; const { q, r } = SFx.parse(k); if (vis.has(k)) sysList.push({ q, r, name: String(t.s.n).toUpperCase(), seen: true }); } }
    for (const e of sysList) { const p = P(e.q, e.r), sx = lmMc.x + (p.x - cam.x) * cam.z, sy = lmMc.y + (p.y - cam.y) * cam.z; if (sx < -60 || sx > W + 60 || sy < -20 || sy > H + 20) continue; label(e.name, p.x, p.y, { px: 10, off: Math.max(12, size * cam.z * .78 + 3), pri: 2, minEff: 17, color: e.seen ? 'rgba(225,242,255,.95)' : 'rgba(185,212,232,.75)', weight: 600 }); }
  }
  /* Settlement hints for the shared screen: each captain's closest founding site pulses in their own colour. */
  function drawSettleSites() {
    for (const pl of S.players || []) { const sites = pl.settleSites || {}, col = PCOL[pl.color] || '#58f5a0';
      for (const id in sites) sites[id].slice(0, 2).forEach((st, i) => { const p = P(st.q, st.r); ctx.save(); ctx.globalAlpha = .45 + .25 * Math.sin(T * 3 + i); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([size * .2, size * .15]); hexPath(ctx, p.x, p.y, size * .92); ctx.stroke(); ctx.restore(); if (i === 0) label(`${String(pl.name).toUpperCase()} \u00b7 SETTLE?`, p.x, p.y, { px: 10, off: -Math.max(14, size * cam.z * .95), pri: 3, minEff: 14, color: col, weight: 800 }); }); }
  }
  /* Auto framing: show where the crew is playing, at a scale where names and ships are readable. Falls back to touring each
     captain's territory when the crew is too spread out to read on one screen. */
  function interestPoints() { const pts = []; const add = (q, r, pid, w) => { const p = P(q, r); pts.push({ x: p.x, y: p.y, pid, w }); }; for (const c of S.colonies || []) if (c.ownerPid) add(c.q, c.r, c.ownerPid, c.capital ? 3 : 2); for (const f of S.fleets || []) if (f.owner === 'terran' && f.hp > 0 && f.playerId) { const pl = (S.players || []).find(z => z.id === f.playerId); add(f.q, f.r, f.playerId, pl && pl.fleetId === f.id ? 1.5 : .5); } return pts; }
  function frameOf(pts) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const m = size * S3 * MARGIN_HEX, w = (x1 - x0) + 2 * m, h = (y1 - y0) + 2 * m * .9, z = Math.min(mapBox.w / w, mapBox.h / h), step = size * S3 * .5;
    return { x: Math.round(((x0 + x1) / 2) / step) * step, y: Math.round(((y0 + y1) / 2) / step) * step, z: Math.max(1.08, Math.round(Math.min(z, MAX_EFF / size) * 20) / 20) };
  }
  function homeGalaxyFrame() {
    const home = galaxyById(0);
    if (!home || !home.bounds || !(S.universeMap && S.universeMap.multi)) return null;
    const b = home.bounds;
    const tl = P(b.minCol - Math.floor(b.minRow / 2), b.minRow), br = P(b.maxCol - Math.floor(b.maxRow / 2), b.maxRow);
    const w = Math.max(1, br.x - tl.x), h = Math.max(1, br.y - tl.y);
    const z = Math.max(1.08, Math.min(mapBox.w / w, mapBox.h / h) * .98);
    return { x: (tl.x + br.x) / 2, y: (tl.y + br.y) / 2, z, eff: size * z };
  }
  function homeView(dt) {
    const mc = mapCenter(), full = { x: mc.x, y: mc.y, z: 1.08, eff: size * 1.08 };
    if (viewMode === 'full' || viewMode === 'universe' || !S || !mapBox.w) return (homeCache = full);
    /* 12.30.0: resting view is the home continent, not the whole universe —
     * distant galaxies stay smudges until the couch zooms out (plan §6). */
    const home = homeGalaxyFrame() || full;
    if (!curFx && !fxQueue.length && T - lastActionT > 7) return (homeCache = { x: home.x + Math.sin(T * .05) * size * 1.2, y: home.y + Math.cos(T * .04) * size * .7, z: home.z, eff: size * home.z });
    const pts = interestPoints(); if (!pts.length) return (homeCache = home);
    let fr = frameOf(pts);
    if (size * fr.z < MIN_EFF) { const byP = {}; pts.forEach(p => (byP[p.pid] = byP[p.pid] || []).push(p)); const ids = Object.keys(byP); tourT += dt; if (tourT > 12) { tourT = 0; tourIdx++; }
      const mine = byP[ids[tourIdx % ids.length]], anchor = mine.slice().sort((a, b) => b.w - a.w)[0], reach = size * S3 * 12; // a tour stop centres on the captain's capital or flagship and keeps only what is nearby
      fr = frameOf(mine.filter(p => Math.hypot(p.x - anchor.x, p.y - anchor.y) <= reach)); }
    return (homeCache = { x: fr.x, y: fr.y, z: fr.z, eff: size * fr.z });
  }
  function cycleView() { viewMode = viewMode === 'auto' ? 'universe' : viewMode === 'universe' ? 'full' : 'auto'; store.set('sfTvView', viewMode); cam.hold = 0; applyPrefs(); flashDispPanel(); }

  /* ───────── 12.34.0 Phase 6: minimap, altitude, edge rails ─────────
     Bottom-right cluster (minimap + ready state) on TV and broadcast;
     baked silhouette masks reused, redraw on state/camera change only
     (plan §4/Phase 6 perf). D-pad: focus the minimap, arrows aim the
     cursor, OK/Enter jumps the camera; tap/click jumps directly.
     Broadcast: same picture, no interactive chrome (CSS + guards). */
  let mmBake = null, mmSig = '', mmViewKey = '', mmCursor = null, mmFocused = false, mmAiming = false; /* 12.39.0 Karl: minimap aim is explicit (OK in/out) so D-pad focus can always leave */
  const mmCanvas = () => $('minimap');
  function mmViewport() {
    const x0 = ox - S3 * size * .5, y0 = oy - size * .75;
    const mw = S3 * size * SFx.W, mh = 1.5 * size * SFx.H;
    return ART.minimapViewport((cam.x - x0) / mw, (cam.y - y0) / mh,
      (W / 2 / cam.z) / mw, (H / 2 / cam.z) / mh);
  }
  function drawMinimapTv(force) {
    const cv = mmCanvas(); if (!cv || !S || !cv.getContext) return;
    const sig = ART.minimapSig(S);
    if (!mmBake || sig !== mmSig) {
      mmSig = sig;
      mmBake = ART.bakeMinimap(S, (w, h) => {
        if (!mmBake || !mmBake.canvas) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
        return mmBake.canvas; /* reuse the one bake canvas, never allocate per emit */
      }, territoryColor);
    }
    const vp = mmViewport();
    const key = [vp.x, vp.y, vp.w, vp.h].map(v => v.toFixed(3)).join(',')
      + '|' + (mmCursor ? mmCursor.x.toFixed(3) + ',' + mmCursor.y.toFixed(3) : '')
      + '|' + sig;
    if (!force && key === mmViewKey) return; /* camera/state unchanged: no redraw */
    mmViewKey = key;
    const g = cv.getContext('2d');
    ART.drawMinimap(g, cv.width || 480, cv.height || 288, mmBake, {
      viewport: vp, cursor: mmFocused ? mmCursor : null,
      capitalColor: c => c.ownerPid ? pcol(c.ownerPid) : (FC[c.ownerFaction] || '#ffd166'),
      pipColor: pip => pip.playerId ? pcol(pip.playerId) : '#63eaff'
    });
  }
  function minimapJump(nx, ny) {
    if (!S) return;
    const hex = ART.minimapHexAt(nx, ny), pt = P(hex.q, hex.r);
    if (viewMode === 'universe') { viewMode = 'auto'; store.set('sfTvView', viewMode); }
    focus(pt.x, pt.y, Math.max(homeCache.z, 1.35), 6, true);
    mmCursor = { x: nx, y: ny };
    drawMinimapTv(true);
  }
  let altKey = '';
  function updateAltitude() {
    if (!S) return;
    const eff = size * cam.z;
    const alt = viewMode === 'universe' || eff < 8 ? 'UNIVERSE VIEW'
      : eff > 18 ? 'ACTION VIEW' : 'GALAXY VIEW';
    let gal = galaxyById(0);
    if (alt !== 'UNIVERSE VIEW') {
      let best = 1e18;
      for (const g2 of galaxiesOf()) {
        if (!g2.discovered || !g2.centre) continue;
        const pt = P(g2.centre.q, g2.centre.r), d = Math.hypot(pt.x - cam.x, pt.y - cam.y);
        if (d < best) { best = d; gal = g2; }
      }
    }
    const name = alt === 'UNIVERSE VIEW' ? 'THE UNIVERSE'
      : String((gal && gal.name) || 'HOME GALAXY').toUpperCase();
    const key = alt + '|' + name;
    if (key === altKey) return; /* diffed: DOM write only on change */
    altKey = key;
    const a = $('altitudeLbl'), n = $('galaxyName');
    if (a) a.textContent = alt;
    if (n) n.textContent = name;
  }

  /* ───────── effects ───────── */
  const burst = (x, y, col, n = 14, sp = 90, life = .7, sz = 2.2) => { n = Math.min(Math.max(0, Q().cap - parts.length), Math.max(1, Math.round(n * Q().parts))); if (!n) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (.6 + Math.random() * .6), max: life, col, sz }); } };
  const ringFx = (x, y, r1, col, life = .9, w = 3) => rings.push({ x, y, r1, life, max: life, col, w });
  const floatTxt = (x, y, text, col, big) => floats.push({ x, y, text, col, life: 1.5, max: 1.5, big });
  const colFor = (fx, def) => fx.color && /^#/.test(fx.color) ? fx.color : fx.color != null && typeof fx.color === 'number' ? PCOL[fx.color] : (FC[fx.owner] || def || '#fff');
  function startFx(fx, spd) {
    const k = fx.type; fx.t = 0; fx.dur = 0;
    if (k === 'move') { const a = anims[fx.id]; if (a) { a.pending = Math.max(0, a.pending - 1); if(fx.teleport){a.q=fx.path[fx.path.length-1].q;a.r=fx.path[fx.path.length-1].r;a.path=[];}else{a.path = fx.path.slice(1).map(p => ({ q: p.q, r: p.r })); a.speed = 6.5 * spd;} fx.dur = 99; snd('move', fx.path[0].q, fx.path[0].r); } const end=fx.path[fx.path.length-1],p=P(end.q,end.r),unit=S.fleets.find(x=>x.id===fx.id),captain=unit&&S.players.find(x=>x.id===unit.playerId),rival=unit&&S.factions.find(x=>x.id===unit.owner);focus(p.x,p.y,fx.spectacle?2.45:1.28,fx.spectacle?4.2:1.25,!!fx.spectacle);if(captain)bannerQ.push({text:captain.name.toUpperCase()+' · FLEET MOVEMENT',sub:'EXPEDITIONARY COMMAND',color:PCOL[captain.color]||'#63eaff',small:true});else if(rival)bannerQ.push({text:rival.name.toUpperCase()+' · FLEET MOVEMENT',sub:'RIVAL CIVILIZATION ACTIVITY',color:rival.color||'#ff9b73',small:true}); }
    else if (k === 'spawn') { const p = P(fx.q, fx.r), col = colFor(fx); snd('spawn', fx.q, fx.r); ringFx(p.x, p.y, size * 1.6, col, .8); burst(p.x, p.y, col, 16, 80); if (fx.id && anims[fx.id]) anims[fx.id].hidden = false; fx.dur = .35; for (const id in anims) if (anims[id].hidden && anims[id].spawnAt && anims[id].spawnAt.q === fx.q && anims[id].spawnAt.r === fx.r) anims[id].hidden = false; }
    else if (k === 'attack') { fx.dur = fx.kind === 'cannon' ? .85 : .65; fx.hitDone = false; fx.bt = 0; beams.push(fx); snd(fx.kind || 'laser', fx.from.q, fx.from.r); lastCombat = T; const a1 = P(fx.from.q, fx.from.r), b1 = P(fx.to.q, fx.to.r); focus((a1.x + b1.x) / 2, (a1.y + b1.y) / 2, 1.95, 2.2, true); }
    else if (k === 'destroy') {
      const p = P(fx.q, fx.r), big = fx.big; snd(big ? 'bigboom' : 'boom', fx.q, fx.r); lastCombat = T; focus(p.x, p.y, big ? 2.2 : 1.85, big ? 3.2 : 1.9, true); burst(p.x, p.y, '#ffb36b', big ? 50 : 24, big ? 220 : 130, big ? 1.4 : .9, 3); burst(p.x, p.y, '#fff', 10, 80, .5, 2); ringFx(p.x, p.y, size * (big ? 3.4 : 1.8), '#ffcf8a', big ? 1.2 : .8, 4);
      if (big) { shake = Math.max(shake, 14); flash = .5; } else shake = Math.max(shake, 5);
      delete ghosts[fx.id]; if (fx.what === 'fleet' || fx.what === 'player') { const a = anims[fx.id]; if (a && fx.what === 'fleet') delete anims[fx.id]; } fx.dur = .55;
    }
    else if (k === 'found') { const p = P(fx.q, fx.r); snd('found'); focus(p.x, p.y, 2.15, 3.4, true); ringFx(p.x, p.y, size * 3, colFor(fx, '#63eaff'), 1.4, 4); ringFx(p.x, p.y, size * 2, '#fff', 1, 2); burst(p.x, p.y, '#63eaff', 30, 120, 1.1); bannerQ.push({ text: 'COLONY FOUNDED', sub: fx.name, color: '#63eaff', small: true }); }
    else if (k === 'build' || k === 'refit') { const p = P(fx.q, fx.r); snd('build', fx.q, fx.r); focus(p.x, p.y, 1.35, 1.8); ringFx(p.x, p.y, size * 2.1, '#ffd166', 1.1, 3); ringFx(p.x, p.y, size * 1.2, '#fff', .7, 1.5); burst(p.x, p.y, '#ffd166', 22, 95, 1, 2.4); bannerQ.push({ text: k === 'refit' ? 'FLEET REFITTED' : 'CONSTRUCTION COMPLETE', sub: fx.name || (k === 'refit' ? 'A new configuration is ready' : 'A new structure joins the settlement'), color: '#ffd166', small: true }); }
    else if (k === 'relic') { const p = P(fx.q, fx.r), col = fx.color || '#d36bff'; snd('achieve', fx.q, fx.r); focus(p.x, p.y, 1.5, 2.1); ringFx(p.x, p.y, size * 2.8, col, 1.5, 4); ringFx(p.x, p.y, size * 1.5, '#fff', .9, 2); burst(p.x, p.y, col, 36, 150, 1.3, 3); burst(p.x, p.y, '#fff', 12, 75, .7, 2); }
    else if (k === 'tradeRoute') { const a = P(fx.from.q, fx.from.r), b = P(fx.to.q, fx.to.r), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; snd('tech'); focus(x, y, 1.28, 2.4); ringFx(a.x, a.y, size * 2, '#ffd166', .9); ringFx(b.x, b.y, size * 2, '#ffd166', .9); bannerQ.push({ text: 'TRADE LANE OPEN', sub: 'Two settlements joined across the Reach', color: '#ffd166', small: true }); }
    else if (k === 'scan') { const p = P(fx.q, fx.r); snd('scan', fx.q, fx.r); ringFx(p.x, p.y, size * S3 * (fx.radius + .5), colFor(fx), fx.big ? 1.6 : 1.1, 3); ringFx(p.x, p.y, size * S3 * (fx.radius * .6), '#fff', .9, 1.5); }
    else if (k === 'extract') { const p = P(fx.q, fx.r); snd('extract', fx.q, fx.r); burst(p.x, p.y, '#ffd166', 18, 70, .9); }
    else if(k==='wormhole'){const a=P(fx.from.q,fx.from.r),b=P(fx.to.q,fx.to.r);snd('warp',fx.from.q,fx.from.r);focus(b.x,b.y,1.9,3.5,true);ringFx(a.x,a.y,size*4,'#7beaff',1.4,4);ringFx(b.x,b.y,size*5,'#7beaff',1.8,5);burst(b.x,b.y,'#7beaff',42,150,1.4,3);bannerQ.push({text:'WORMHOLE TRANSIT',sub:'A new region of the galaxy is revealed',color:'#7beaff'});}
    else if (k === 'discovery') { const p=P(fx.q,fx.r);snd('wonder',fx.q,fx.r);focus(p.x,p.y,1.8,3.1,true);ringFx(p.x,p.y,size*4,'#d8b7ff',1.5,5);ringFx(p.x,p.y,size*2.6,'#63eaff',1.2,3);burst(p.x,p.y,'#d8b7ff',52,180,1.4,3);bannerQ.push({text:'GALACTIC DISCOVERY',sub:fx.name||'A new mystery',color:fx.color||'#d8b7ff'}); }
    else if (k === 'investigate') { const p = P(fx.q, fx.r); snd('investigate', fx.q, fx.r); setTimeout(() => snd(fx.ok ? 'ok' : 'bad'), 380); ringFx(p.x, p.y, size * 1.7, fx.ok ? '#6cf0bc' : '#ff647f', 1); floatTxt(p.x, p.y - size, `${fx.roll} → ${fx.total} vs ${fx.dc}`, fx.ok ? '#6cf0bc' : '#ff647f', true); burst(p.x, p.y, fx.ok ? '#ffd166' : '#ff647f', 18, 90); }
    else if (k === 'heal') { const p = P(fx.q, fx.r); snd('heal', fx.q, fx.r); ringFx(p.x, p.y, size * (fx.wave ? 3 : 1.4), '#6cf0bc', 1); floatTxt(p.x, p.y - size * .6, '+' + fx.amount, '#6cf0bc'); }
    else if (k === 'falseContact') { const p=P(fx.q,fx.r);snd('alarm');focus(p.x,p.y,1.25,1.1);ringFx(p.x,p.y,size*2.5,'#ff9b73',1.1,3);bannerQ.push({text:'UNVERIFIED SENSOR CONTACT',sub:'Signal analysis required',color:'#ff9b73',small:true}); }
    else if (k === 'cloak') { const p = P(fx.q, fx.r); snd('cloak', fx.q, fx.r); ringFx(p.x, p.y, size * 1.4, '#b28bff', .9); }
    else if (k === 'levelup') { snd('levelup'); if (fx.q != null) { const p = P(fx.q, fx.r); ringFx(p.x, p.y, size * 2.4, '#ffd166', 1.2, 3); floatTxt(p.x, p.y - size, `LEVEL ${fx.level}!`, '#ffd166', true); } }
    else if (k === 'bud') { const p = P(fx.q, fx.r); snd('pulse', fx.q, fx.r); focus(p.x, p.y, 1.4, 1.8); ringFx(p.x, p.y, size * 2.2, FC[fx.faction], 1.2, 3); burst(p.x, p.y, FC[fx.faction], 26, 100, 1); }
    else if (k === 'storm') { const p = P(fx.q, fx.r); snd('storm', fx.q, fx.r); for (let i = 0; i < 6; i++) setTimeout(() => { burst(p.x + (Math.random() - .5) * size * 2.4, p.y + (Math.random() - .5) * size * 2.4, '#9fd8ff', 8, 60, .4, 1.6); ringFx(p.x + (Math.random() - .5) * size * 2, p.y + (Math.random() - .5) * size * 2, size * .6, '#cfeaff', .35, 1.5); }, i * 110); ringFx(p.x, p.y, size * 2.6, '#7ac8ff', 1.2, 3); shake = Math.max(shake, 4); }
    else if (k === 'hazard') { const p=P(fx.q,fx.r),col={ion:'#73eaff',debris:'#ffc66d',radiation:'#9df27b',shear:'#ce9bff'}[fx.hazard]||'#ff9b73';snd('storm',fx.q,fx.r);ringFx(p.x,p.y,size*1.8,col,1.1,3);burst(p.x,p.y,col,18,75,.7,2.3);floatTxt(p.x,p.y-size*.7,'−'+fx.damage+' HULL / SHIELD',col,true); }
    else if (k === 'pulse') { const p = P(fx.q, fx.r); snd('pulse'); for (let i = 0; i < 3; i++) setTimeout(() => ringFx(p.x, p.y, size * 8, '#ff647f', 1.6, 3), i * 250); flash = .25; }
    else if (k === 'roar') { const p = P(fx.q, fx.r); snd('roar'); lastCombat = T; focus(p.x, p.y, 2.0, 2.5, true); ringFx(p.x, p.y, size * 5.5, '#ff3b5c', 1.1, 5); ringFx(p.x, p.y, size * 3.5, '#fff', .8, 2); shake = Math.max(shake, 10); fx.dur = .3; }
    else if (k === 'doom') { const p = P(fx.q, fx.r); snd('doom'); focus(p.x, p.y, 2.3, 4.0, true); for (let i = 0; i < 4; i++) setTimeout(() => ringFx(p.x, p.y, size * 10, '#ff3b5c', 1.8, 5), i * 300); burst(p.x, p.y, '#ff3b5c', 80, 260, 1.6, 3.5); shake = 26; flash = .8; fx.dur = .6; }
    else if (k === 'banner') bannerQ.push({ text: fx.text, sub: fx.sub, color: fx.color, small: fx.small, doom: fx.doom });
    else if (k === 'turn') { snd('turn'); const sw = $('sweep'); sw.classList.remove('go'); void sw.offsetWidth; sw.classList.add('go'); bannerQ.push({ text: 'CYCLE ' + String(fx.turn).padStart(2, '0'), sub: fx.headline || '', color: '#63eaff', small: true }); }
    else if (k === 'tech') { snd('tech'); showTech(fx); }
    else if (k === 'victory') { /* HUD handles the overlay; sound plays there */ }
    else if (k === 'diplo') snd(fx.up ? 'diplo' : 'diploBad'), bannerQ.push({ text: fx.up ? 'RELATIONS IMPROVE' : 'TALKS STALL', sub: (S.factions.find(f => f.id === fx.faction) || {}).name || '', color: fx.up ? '#6cf0b0' : '#ffae5c', small: true });
    else if (k === 'contact') { snd('comms'); const F = S.factions.find(f => f.id === fx.faction); if (F) bannerQ.push({ text: 'FIRST CONTACT', sub: F.name, color: F.color }); }
    else if (k === 'nemesis') { const p = P(fx.q, fx.r); snd('alarm'); focus(p.x, p.y, 1.6, 2.8); ringFx(p.x, p.y, size * 3, FC[fx.faction] || '#f55', 1.4, 4); burst(p.x, p.y, '#ff3b5c', 40, 160, 1.2, 3); flash = .3; bannerQ.push({ text: 'A NEMESIS RISES', sub: `${fx.name} · rank ${fx.rank}`, color: '#ff3b5c' }); }
    else if (k === 'secret') { snd('achieve'); bannerQ.push({ text: 'SECRET OBJECTIVE COMPLETE', sub: 'Someone is quietly good at their job', color: '#ffd166', small: true }); }
    else if (k === 'traitor') { snd('alarm'); flash = .35; shake = Math.max(shake, 6); }
    else if (k === 'sabotage') { snd('bad'); flash = .4; shake = Math.max(shake, 9); }
    else if (k === 'accuse') snd('vote');
    else if (k === 'surge') { snd('alarm'); flash = .2; }
    else if (k === 'surgeEnd') snd(fx.tier === 'fail' ? 'bad' : 'tech');
    else if (k === 'surgehit') { const p = P(fx.q, fx.r); snd('bigboom'); focus(p.x, p.y, 1.7, 2.6, true); ringFx(p.x, p.y, size * 4, '#fff', 1.2, 4); burst(p.x, p.y, '#b28bff', 60, 220, 1.2, 3); floatTxt(p.x, p.y - size * 1.5, '−' + fx.dmg, '#fff', true); shake = Math.max(shake, 12); }
    else if (k === 'comms') snd('comms');
    else if (k === 'vote') snd('vote');
    else if (k === 'council') snd('council');
    else if (k === 'event') { snd({ windfall: 'ok', plague: 'bad', rebellion: 'bad', derelict: 'ping', ion_storm: 'storm', reinforce: 'alarm' }[fx.kind] || 'comms'); if (fx.kind === 'derelict' && fx.q != null) { const p = P(fx.q, fx.r); ringFx(p.x, p.y, size * 2, '#ffd166', 1.2); } }
    else if (k === 'era') { snd('wonder'); cine(4); bannerQ.push({ text: `ERA \u00b7 ${fx.name}`, sub: fx.tagline, color: '#ffd166' }); const mc = mapCenter(); ringFx(mc.x, mc.y, size * 9, '#ffd166', 2.4, 6); ringFx(mc.x, mc.y, size * 5, '#fff', 1.6, 2); if (!REDUCED) shake = Math.max(shake, 6); }
    else if (k === 'eraEvent') { snd('tech'); bannerQ.push({ text: fx.title, sub: fx.text, color: fx.color || '#7fd1ff', small: true }); }
    else if (k === 'cache') {
      if (['epic', 'legendary', 'unique'].includes(fx.rarity)) {
        const cap = capitalOf(fx.pid), col = fx.rarity === 'unique' ? '#ff6bd6' : fx.rarity === 'legendary' ? '#ffc857' : '#c58bff'; snd('achieve');
        if (cap) { const p = P(cap.q, cap.r); focus(p.x, p.y, 1.7, 3, false); ringFx(p.x, p.y, size * 3.2, col, 1.6, 5); burst(p.x, p.y, col, 40, 140, 1.2, 3); }
        if (fx.rarity !== 'epic') cine(3);
        bannerQ.push({ text: `${fx.rarity.toUpperCase()} CACHE`, sub: `${fx.name || 'A captain'} recovers something extraordinary`, color: col, small: fx.rarity === 'epic' });
      }
    }
    else if (k === 'crewGoal') { snd('tech'); bannerQ.push({ text: 'CREW GOAL COMPLETE', sub: `${fx.title}${fx.streak >= 2 ? ` \u00b7 crew streak ${fx.streak}` : ''}`, color: '#ffd166' }); }
    else if (k === 'raceEnd') { snd('achieve'); bannerQ.push({ text: fx.winner ? `${String(fx.winner).toUpperCase()} WINS` : 'RACE UNCLAIMED', sub: fx.title, color: colFor(fx, '#ffd166'), small: true }); }
    else if (k === 'directive') { if (fx.kind === 'fullSpectrum') { snd('achieve'); bannerQ.push({ text: 'FULL SPECTRUM', sub: `${fx.name || 'A captain'} cleared every directive`, color: colFor(fx, '#ffd166'), small: true }); } }
    else if (k === 'training') { if (fx.graduated) { snd('tech'); bannerQ.push({ text: 'TRAINING COMPLETE', sub: `${fx.name || 'A captain'} is ready for the Reach`, color: colFor(fx, '#63eaff'), small: true }); } }
    else if (k === 'wonder') { const p = P(fx.q, fx.r); snd('wonder'); focus(p.x, p.y, 1.7, 3.4); ringFx(p.x, p.y, size * 4, '#ffd166', 1.8, 5); ringFx(p.x, p.y, size * 2.6, '#fff', 1.2, 2); burst(p.x, p.y, '#ffd166', 70, 200, 1.6, 3); bannerQ.push({ text: 'WONDER COMPLETED', sub: fx.name + ' — ' + fx.desc, color: '#ffd166' }); }    else if (k === 'achievement') { snd('achieve'); bannerQ.push({ kind: 'ach', title: fx.title, desc: (fx.by ? fx.by + ' · ' : '') + fx.desc }); }
    return fx;
  }
  const BLOCK = { move: 1, attack: 1, spawn: 1, destroy: 1, roar: 1, doom: 1 };
  function processFx(dt) {
    const spd = 1 + Math.min(2.2, fxQueue.length / 10);
    if (curFx) {
      curFx.t += dt;
      if (curFx.type === 'move') { const a = anims[curFx.id]; if (!a || !a.path.length) curFx = null; else if (curFx.t > 6) { a.path = []; curFx = null; } }
      else if (curFx.t >= curFx.dur / Math.sqrt(spd)) curFx = null;
    }
    while (!curFx && fxQueue.length) {
      const fx = startFx(fxQueue.shift(), spd);
      if (BLOCK[fx.type] && fx.dur > 0) curFx = fx;
    }
  }
  function drawBeam(b, dt) {
    const A = P(b.from.q, b.from.r), B = P(b.to.q, b.to.r), col = colFor(b, '#fff'), k = b.kind, prog = Math.min(1, b.bt / .35), tail = Math.max(0, Math.min(1, (b.bt - .12) / .35));
    const x1 = A.x + (B.x - A.x) * tail, y1 = A.y + (B.y - A.y) * tail, x2 = A.x + (B.x - A.x) * prog, y2 = A.y + (B.y - A.y) * prog;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.lineCap = 'round';
    if (k === 'swarm') { for (let i = 0; i < 6; i++) { const u = (prog + i * .09) % 1, off = Math.sin(u * 20 + i) * size * .25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(A.x + (B.x - A.x) * u + off, A.y + (B.y - A.y) * u - off, 2.5, 0, 7); ctx.fill(); } }
    else if (k === 'cannon') { ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.arc(x2, y2, 5 + prog * 4, 0, 7); ctx.fill(); }
    else if (k === 'arc') { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A.x, A.y); for (let i = 1; i < 8; i++) { const u = i / 8 * prog; ctx.lineTo(A.x + (B.x - A.x) * u + (Math.random() - .5) * 14, A.y + (B.y - A.y) * u + (Math.random() - .5) * 14); } ctx.lineTo(x2, y2); ctx.stroke(); }
    else if (k === 'psi') { for (let i = 0; i < 3; i++) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(B.x, B.y, size * (.3 + ((b.bt * 1.6 + i / 3) % 1) * 1.1), 0, 7); ctx.stroke(); } }
    else if (k === 'void') { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(A.x, A.y); for (let i = 1; i < 10; i++) { const u = i / 10 * prog; ctx.lineTo(A.x + (B.x - A.x) * u + Math.sin(T * 12 + i) * 8, A.y + (B.y - A.y) * u + Math.cos(T * 9 + i) * 8); } ctx.stroke(); }
    else { ctx.lineWidth = k === 'beam' ? 4 : k === 'turret' ? 3 : 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
    if (!b.hitDone && b.bt >= .32) {
      b.hitDone = true; snd(b.hit ? (b.crit ? 'crit' : 'hit') : 'miss', b.to.q, b.to.r);
      if (b.hit) { burst(B.x, B.y, col, b.crit ? 26 : 12, b.crit ? 150 : 90, .6); ringFx(B.x, B.y, size * (b.crit ? 1.8 : 1), col, .5, 2); floatTxt(B.x, B.y - size * .5, (b.crit ? 'CRIT ' : '') + '−' + b.dmg, b.crit ? '#ffd166' : '#fff', b.crit); if (b.crit) shake = Math.max(shake, 6); else if (b.dmg > 10) shake = Math.max(shake, 2.5); }
      else floatTxt(B.x, B.y - size * .5, 'MISS', '#8aa6bb');
    }
  }
  function updateFx(dt) {
    for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.bt += dt; if (b.bt > b.dur + .3) beams.splice(i, 1); }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.life -= dt; f.y -= 22 * dt; if (f.life <= 0) floats.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].life -= dt; if (rings[i].life <= 0) rings.splice(i, 1); }
    shake *= Math.pow(.02, dt); if (shake < .2) shake = 0; flash = Math.max(0, flash - dt * 1.4);
  }
  function drawFxLayer() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    rings.forEach(r => { const u = 1 - r.life / r.max; ctx.strokeStyle = r.col; ctx.globalAlpha = Math.max(0, 1 - u); ctx.lineWidth = r.w; ctx.beginPath(); ctx.arc(r.x, r.y, r.r1 * Math.sqrt(u), 0, 7); ctx.stroke(); });
    parts.forEach(p => { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (.4 + p.life / p.max), 0, 7); ctx.fill(); });
    ctx.restore(); ctx.globalAlpha = 1;
    floats.forEach(f => { ctx.globalAlpha = Math.min(1, f.life / .6); ctx.font = `900 ${size * (f.big ? .62 : .48)}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = f.col; ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.fillText(f.text, f.x, f.y); }); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }

  /* ───────── animation state ───────── */
  const heading = (a, q, r) => { const A = P(a.q, a.r), B = P(q, r); return Math.atan2(B.y - A.y, B.x - A.x); };
  function stepAnims(dt) {
    for (const id in anims) {
      const a = anims[id]; if (!a.path || !a.path.length) continue;
      const g = a.path[0], A = P(a.q, a.r), B = P(g.q, g.r), dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, step = (a.speed || 6) * size * 1.7 * dt;
      a.ang += ((Math.atan2(dy, dx) - a.ang + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 12);
      if (Math.random() < .8) parts.push({ x: A.x, y: A.y, vx: (Math.random() - .5) * 14, vy: (Math.random() - .5) * 14, life: .6, max: .6, col: a.col || '#8cf', sz: 2.6 });
      if (d <= step) { a.q = g.q; a.r = g.r; a.path.shift(); } else { const u = step / d; a.q += (g.q - a.q) * u; a.r += (g.r - a.r) * u; }
    }
  }

  const battleVisuals = Object.create(null);
  function drawBattleOverlay() {
    const b = S && S.battle; if (!b || b.status !== 'active') return;
    const cell = Math.max(13, Math.min(25, H / 31)), bw = cell * 11, bh = cell * 11, x0 = Math.max(16, (W - bw) * .5), y0 = Math.max(70, (H - bh) * .48);
    ctx.save(); ctx.fillStyle = 'rgba(2,8,19,.88)'; ctx.strokeStyle = 'rgba(99,234,255,.65)'; ctx.lineWidth = 1.5; ctx.shadowColor = '#000'; ctx.shadowBlur = 28;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0 - 22, y0 - 48, bw + 44, bh + 86, 14); else ctx.rect(x0 - 22, y0 - 48, bw + 44, bh + 86); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
    ctx.fillStyle = '#63eaff'; ctx.font = '900 13px Segoe UI,sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`TACTICAL ENGAGEMENT  /  ROUND ${b.round}  /  LEVIATHAN PHASE ${b.bossPhase||0}`, x0 - 7, y0 - 25);
    for (let y=0;y<11;y++) for(let x=0;x<11;x++){ const cx=x0+(x+.5)*cell, cy=y0+(y+.5)*cell; hexPath(ctx,cx,cy,cell*.43); ctx.fillStyle=(x+y)%2?'rgba(30,65,92,.45)':'rgba(16,42,65,.55)';ctx.fill();const terr=(b.terrain||[]).find(t=>t.x===x&&t.y===y);if(terr){ctx.fillStyle=terr.kind==='rock'?'rgba(160,180,195,.75)':terr.kind==='cover'?'rgba(80,190,220,.55)':'rgba(255,110,65,.55)';ctx.fill();ctx.fillStyle='#e9f7ff';ctx.font='900 10px Segoe UI';ctx.textAlign='center';ctx.fillText(terr.kind==='rock'?'◆':terr.kind==='cover'?'▣':'⚡',cx,cy+3);}ctx.strokeStyle='rgba(99,234,255,.13)';ctx.stroke(); }
    (b.units||[]).filter(u=>u.hp>0).forEach((u,i)=>{const visual=battleVisuals[u.id]||(battleVisuals[u.id]={x:u.x,y:u.y});visual.x+=(u.x-visual.x)*.16;visual.y+=(u.y-visual.y)*.16;const cx=x0+(visual.x+.5)*cell,cy=y0+(visual.y+.5)*cell,col=u.side==='crew'?'#63eaff':'#ff647f',pulse=.82+.18*Math.sin(T*5+i);ctx.save();ctx.translate(cx,cy);ctx.shadowColor=col;ctx.shadowBlur=14*pulse;ctx.fillStyle=col;ctx.globalAlpha=.22;ctx.beginPath();ctx.arc(0,0,cell*.48*pulse,0,7);ctx.fill();ctx.globalAlpha=1;ctx.beginPath();if(u.side==='crew'){ctx.moveTo(0,-cell*.34);ctx.lineTo(cell*.32,cell*.23);ctx.lineTo(0,cell*.12);ctx.lineTo(-cell*.32,cell*.23);}else{ctx.moveTo(0,-cell*.34);ctx.lineTo(cell*.34,0);ctx.lineTo(0,cell*.34);ctx.lineTo(-cell*.34,0);}ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#eafaff';ctx.globalAlpha=.65;ctx.lineWidth=1;ctx.stroke();ctx.restore();ctx.fillStyle='#152436';ctx.fillRect(cx-cell*.35,cy+cell*.36,cell*.7,3);ctx.fillStyle=u.hp/u.maxHp<.3?'#ff647f':col;ctx.fillRect(cx-cell*.35,cy+cell*.36,cell*.7*Math.max(0,u.hp/u.maxHp),3);ctx.fillStyle='#e9f7ff';ctx.font=`700 ${Math.max(8,cell*.25)}px Segoe UI`;ctx.textAlign='center';ctx.fillText(`${Math.ceil(u.hp)}`,cx,cy+cell*.62);});
    // Server-authoritative weapon events are rendered as short-lived, animated beam effects.
    (b.actionFx||[]).forEach(fx=>{const age=(Date.now()-(fx.at||0))/1000;if(age<0||age>.65)return;const u=age/.65,A={x:x0+(fx.from.x+.5)*cell,y:y0+(fx.from.y+.5)*cell},B={x:x0+(fx.to.x+.5)*cell,y:y0+(fx.to.y+.5)*cell};ctx.save();ctx.globalAlpha=1-u;ctx.strokeStyle=fx.color||'#baf7ff';ctx.shadowColor=fx.color||'#63eaff';ctx.shadowBlur=18;ctx.lineWidth=4*(1-u)+1;ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ctx.restore();});
    // Weapon tracers pulse across the tactical board so the TV view reads as a battle, not a static diagram.
    const crew=(b.units||[]).filter(u=>u.hp>0&&u.side==='crew'),hostiles=(b.units||[]).filter(u=>u.hp>0&&u.side==='hostile');if(crew.length&&hostiles.length){const shooter=crew[Math.floor(T*1.7)%crew.length],target=hostiles[Math.floor(T*.9)%hostiles.length],phase=(T*1.8)%1,A={x:x0+(shooter.x+.5)*cell,y:y0+(shooter.y+.5)*cell},B={x:x0+(target.x+.5)*cell,y:y0+(target.y+.5)*cell};ctx.save();ctx.globalAlpha=.8*(1-phase);ctx.strokeStyle='#baf7ff';ctx.shadowColor='#63eaff';ctx.shadowBlur=12;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(A.x+(B.x-A.x)*phase,A.y+(B.y-A.y)*phase);ctx.stroke();ctx.restore();}
    ctx.fillStyle='#9fb7c9';ctx.font='700 10px Segoe UI';ctx.textAlign='left';ctx.fillText('CYAN · CREW     RED · HOSTILE     ◆ ROCK   ▣ COVER   ⚡ HAZARD',x0-7,y0+bh+21);ctx.restore();
  }

  /* ───────── main render ───────── */
  let last = performance.now(), frameErrLogged = false;
  // 12.28.1 map-blank watchdog: a throw mid-frame must never leave the shared
  // screen with HUD but no galaxy. Log once, rebuild the layers, restore
  // stage opacity, and keep rendering next frame.
  function frame(now) {
    try { frameInner(now); } catch (err) {
      if (!frameErrLogged) { frameErrLogged = true; console.error('STARFALL TV frame failed; rebuilding map layers', err); }
      try { buildBackground(); } catch (_) {}
      stat = null; statOld = null; statNeb = null; statBorder = null; statOldNeb = null; statOldBorder = null; statView = null; statViewNeb = null; statViewBorder = null; statViewCam = null; statDirty = true;
      if (stage.style.opacity && stage.style.opacity !== '1' && !(window.STARFALL_3D && window.STARFALL_3D.effective)) stage.style.opacity = '1';
    }
  }
  function frameInner(now) {
    const dt = Math.min(.06, (now - last) / 1000); last = now; T += dt; requestAnimationFrame(frame);
    if (!S) {
      // Draw a standby scene while waiting for the first game-state event.
      if (!W || !H) layout();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.ready && window.STARFALL_SPACEFX.enabled !== false) {
        window.STARFALL_SPACEFX.draw(T);
      } else if (bgLayer && starLayer) {
        ctx.drawImage(bgLayer, 0, 0, W, H);
        const off = (T * 4) % W;
        ctx.globalAlpha = .9;
        ctx.drawImage(starLayer, -off, 0, W * 2, H);
        ctx.drawImage(starLayer, W * 2 - off, 0, W * 2, H);
        ctx.globalAlpha = 1;
      }
      $('lobby')?.classList.add('on');
      return;
    }
    processFx(dt); stepAnims(dt); updateFx(dt); qualityTick(dt); if (REDUCED) shake = 0;
    moodT += dt; if (moodT > 1) { moodT = 0; updateMood(); }
    const mc0 = mapCenter(); lmMc = mc0; if (!cam.ready) { const h0 = homeView(0); cam.x = cam.tx = h0.x; cam.y = cam.ty = h0.y; cam.z = cam.tz = h0.z; cam.ready = true; } cam.hold -= dt; if (cam.hold <= 0) { const hv = homeView(dt); cam.tx = hv.x; cam.ty = hv.y; cam.tz = hv.z; } const ck = 1 - Math.exp(-dt * 2.6); cam.z += (cam.tz - cam.z) * ck; cam.x += (cam.tx - cam.x) * ck; cam.y += (cam.ty - cam.y) * ck; for (const id in ghosts) if (T - ghosts[id].born > 25) { delete ghosts[id]; if (anims[id] && !S.fleets.some(f => f.id === id)) delete anims[id]; }
    if (!(viewMode === 'universe' || (viewMode === 'full' && SFx.lodFor(size * cam.tz) === 'universe' && galaxiesOf().length > 1)) && (!stat || statDirty)) { buildStatic(); statDirty = false; statView = null; statViewCam = null; }
    // 12.26.1 crisp shared view: the terrain layer is re-rendered at the
    // camera's own zoom at ANY zoom (the old settled && z>1.25 gate meant the
    // home view never sharpened and the slow drift rarely settled, so the
    // baked map was always stretched = blurry). Between rebuilds the layer is
    // drawn with the exact residual transform for the camera's drift, and it
    // is rebuilt (throttled) once drift/zoom would resample it noticeably.
    const viewDrift = statViewCam ? Math.hypot(cam.x - statViewCam.x, cam.y - statViewCam.y) * cam.z : Infinity;
    const viewZoomOff = statViewCam ? Math.abs(cam.z / statViewCam.z - 1) : Infinity;
    if (!(viewMode === 'universe' || (viewMode === 'full' && SFx.lodFor(size * cam.tz) === 'universe' && galaxiesOf().length > 1)) && (!statView || viewDrift > Math.min(48, size * 1.2) || viewZoomOff > .05) && T - lastViewBuild > QLV[qLevel].statViewThrottle) { buildStatic(true); lastViewBuild = T; } // §4: view rebuild throttled per quality
    const viewOk = !!(statView && statViewCam); if (statFade < 1) statFade = Math.min(1, statFade + dt * 1.6);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const shx = shake ? (Math.random() - .5) * shake : 0, shy = shake ? (Math.random() - .5) * shake : 0;
    ctx.save(); ctx.translate(shx, shy);
    if (window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.ready && window.STARFALL_SPACEFX.enabled !== false) window.STARFALL_SPACEFX.draw(T);
    else if (bgLayer && starLayer) { ctx.drawImage(bgLayer, 0, 0, W, H); const off = (T * 4) % W; ctx.globalAlpha = .9; ctx.drawImage(starLayer, -off, 0, W * 2, H); ctx.drawImage(starLayer, W * 2 - off, 0, W * 2, H); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = '#050c1b'; ctx.fillRect(0, 0, W, H); }
    for (let i = 0, nStars = Q().fancy ? 40 : 12; i < nStars; i++) { const x = hash(i, 1) * W, y = hash(i, 2) * H, a = .3 + .7 * Math.abs(Math.sin(T * (.6 + hash(i, 3)) + i)); ctx.fillStyle = `rgba(220,240,255,${a})`; ctx.fillRect(x, y, 1.6, 1.6); }
    if (Q().fancy) drawComets(dt);
    ctx.save(); ctx.translate(mc0.x, mc0.y); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y); lmBegin(); lwF = Math.min(cam.z, 2.2) / cam.z;
    const universeLod = viewMode === 'universe' || (viewMode === 'full' && SFx.lodFor(size * cam.z) === 'universe' && galaxiesOf().length > 1);
    if (universeLod) {
      /* Universe altitude: pre-baked silhouettes + washes + pips only.
       * One drawImage per frame — cheaper than the galaxy view (plan §4). */
      drawUniverseLayer();
      lmFlush(); lwF = 1;
      ctx.restore(); ctx.restore();
      drawBattleOverlay();
      if (vignette) ctx.drawImage(vignette, 0, 0, W, H);
      pumpBanner(); drawMinimapTv(); updateAltitude();
      return;
    }
    /* 12.31.0 layered bakes blitted into the stage: terrain, nebula bake
       at a slow drift offset, border bake at breathing alpha. Offset/alpha
       only — no re-stroking, no new fullscreen DOM layer (layers ≤ 3). */
    const drift = ART.driftOffset(T, { reduced: REDUCED, driftPx: Q().driftPx });
    const breath = ART.borderBreath(T, { reduced: REDUCED, amplitude: Q().breathe });
    if (viewOk) {
      const k = cam.z / statViewCam.z;
      const blit = (img, dx, dy, alpha) => { if (!img) return; ctx.save(); ctx.globalAlpha = alpha; ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (mc0.x * (1 - k) + (statViewCam.x - cam.x) * cam.z + shx + dx), dpr * (mc0.y * (1 - k) + (statViewCam.y - cam.y) * cam.z + shy + dy)); ctx.drawImage(img, 0, 0, W, H); ctx.restore(); };
      blit(statView, 0, 0, 1); blit(statViewNeb, drift.x, drift.y, 1); blit(statViewBorder, 0, 0, breath);
    } else {
      const blitMap = (img, dx, dy, alpha) => { if (!img) return; ctx.globalAlpha = alpha; ctx.drawImage(img, dx / cam.z, dy / cam.z, W, H); ctx.globalAlpha = 1; };
      if (statOld && statFade < 1) { blitMap(statOld, 0, 0, 1 - statFade); blitMap(statOldNeb, drift.x, drift.y, 1 - statFade); blitMap(statOldBorder, 0, 0, (1 - statFade) * breath); }
      blitMap(stat, 0, 0, statFade); blitMap(statNeb, drift.x, drift.y, statFade); blitMap(statBorder, 0, 0, statFade * breath);
    }
    drawRadar(); drawMoons();
    drawSpecials(); drawSettleSites(); queueSystemLabels();
    (S.fleets||[]).filter(u=>u.owner==='terran'&&u.orders?.mode==='patrol'&&(u.orders.route||[]).length>=2).forEach(u=>{const route=u.orders.route;ctx.save();ctx.strokeStyle='#65eaff88';ctx.lineWidth=Math.max(2,size*.05);ctx.setLineDash([size*.18,size*.12]);ctx.beginPath();route.forEach((pt,i)=>{const p=P(pt.q,pt.r);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.stroke();ctx.setLineDash([]);ctx.restore();});
    (S.tradeRoutes || []).filter(r=>r.active!==false&&vis.has(SFx.key(r.a.q,r.a.r))&&vis.has(SFx.key(r.b.q,r.b.r))).forEach(r => { const a = P(r.a.q, r.a.r), b = P(r.b.q, r.b.r); ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,.48)'; ctx.lineWidth = Math.max(2, size * .055); ctx.setLineDash([size * .18, size * .14]); ctx.lineDashOffset = -T * size * .32; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); });
    ART.drawCrossingArcs(ctx, (S.newWorld || {}).crossings, (q, r) => P(q, r), size, T, REDUCED); /* 12.35.0 Phase 7 expedition arcs */
    Object.values(ghosts).forEach(gh => { if (gh.kind === 'colony') drawColony(gh.e, .85); else if (gh.kind === 'stronghold') drawStronghold(gh.e, .85); });
    S.strongholds.forEach(s => { if (!ghosts[s.id] && s.seen !== false && vis.has(SFx.key(s.q, s.r))) drawStronghold(s); });
    S.colonies.forEach(c => { if (!ghosts[c.id] && vis.has(SFx.key(c.q, c.r))) drawColony(c); });
    /* 12.32.0: district silhouettes are baked; live overlay is only a small
       glyph badge at action zoom + turret tracking/targeting line. */
    if (size * cam.z >= 14) Object.entries(S.tiles || {}).forEach(([k, t]) => {
      if (!t.cityBuilding || !vis.has(k)) return;
      const { q, r } = SFx.parse(k), p = P(q, r), id = t.cityBuilding.buildingId;
      const d = ART.districtArt(id), turret = d.kind === 'turret';
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.fillStyle = '#020914cc'; ctx.strokeStyle = d.color; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(size * .52, -size * .52, Math.max(7, size * .24), 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = d.color; ctx.font = `900 ${Math.max(8, size * .3)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d.glyph, size * .52, -size * .52);
      if (turret) {
        const tur = t.cityBuilding.turret; const turRange = tur ? tur.range : (id === 'defense' ? 2 : id === 'flakBattery' ? 3 : id === 'antiCapital' ? 4 : 2);
        const hostile = tur && !tur.operational ? null : (S.fleets || []).find(f => f.owner !== 'terran' && f.hp > 0 && SFx.dist({ q, r }, f) <= turRange);
        if (tur && tur.hp < tur.maxHp) { const w = size * .9; ctx.fillStyle = 'rgba(2,7,17,.85)'; ctx.fillRect(-w / 2, -size * .78, w, Math.max(3, size * .09)); ctx.fillStyle = tur.operational ? '#8df5b7' : '#ff647f'; ctx.fillRect(-w / 2, -size * .78, w * Math.max(0, tur.hp / tur.maxHp), Math.max(3, size * .09)); }
        const angle = hostile ? Math.atan2(P(hostile.q, hostile.r).y - p.y, P(hostile.q, hostile.r).x - p.x) : (REDUCED ? 0 : Math.sin(T * 1.5 + q + r) * .35);
        ctx.rotate(angle); ctx.strokeStyle = d.color; ctx.lineWidth = Math.max(2, size * .065);
        ctx.beginPath(); ctx.moveTo(0, -size * .3); ctx.lineTo(size * .4, -size * .3); ctx.stroke(); ctx.rotate(-angle);
        if (hostile) { ctx.strokeStyle = '#ff637e'; ctx.lineWidth = 2.4; ctx.shadowColor = '#ff637e'; ctx.shadowBlur = Q().fancy ? 12 : 0;
          ctx.beginPath(); ctx.moveTo(size * .08, 0); const hp = P(hostile.q, hostile.r); ctx.lineTo(hp.x - p.x, hp.y - p.y); ctx.stroke(); ctx.shadowBlur = 0; }
      }
      ctx.restore();
    });
    (S.beacons||[]).filter(b=>vis.has(SFx.key(b.q,b.r))).forEach(b=>{const p=P(b.q,b.r),owner=S.players.find(x=>x.id===b.ownerPid),col=owner?PCOL[owner.color]:'#63eaff';ctx.save();ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=14;ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(p.x,p.y,size*.52,0,7);ctx.stroke();ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(p.x,p.y-size*.48);ctx.lineTo(p.x+size*.22,p.y);ctx.lineTo(p.x,p.y+size*.2);ctx.lineTo(p.x-size*.22,p.y);ctx.closePath();ctx.fill();ctx.restore();});
    const cursorTime = Date.now();
    for (const pid in cursors) { const c = cursors[pid]; if (cursorTime - c.t > 7000) { delete cursors[pid]; continue; } const p = P(c.q, c.r), col = PCOL[c.color]; ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.globalAlpha = .6 + .4 * Math.sin(T * 6); hexPath(ctx, p.x, p.y, size * (.95 + .06 * Math.sin(T * 6))); ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.font = `800 ${Math.max(9, size * .3)}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillText('◂ ' + c.name.toUpperCase(), p.x + size * 1.6, p.y - size * .9); }
    drawPings();
    const fleets = S.fleets.slice().sort((a, b) => (a.owner === 'terran') - (b.owner === 'terran'));
    fleets.forEach(f => { const a = anims[f.id]; if (a) drawFleet(f, a); });
    Object.keys(ghosts).forEach(id => { const gh = ghosts[id]; if (gh.kind === 'fleet' && anims[id]) drawFleet(gh.e, anims[id]); });
    beams.forEach(b => drawBeam(b, dt)); drawFxLayer();
    lmFlush(); lwF = 1;
    ctx.restore();
    ctx.restore();
    drawBattleOverlay();
    if (vignette) ctx.drawImage(vignette, 0, 0, W, H);
    if (flash > 0) { ctx.fillStyle = `rgba(255,90,110,${Math.min(.5, flash * .5)})`; ctx.fillRect(0, 0, W, H); }
    if (S.doom.spawned && !S.doom.defeated) { const g = ctx.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, H); g.addColorStop(0, 'rgba(255,40,70,0)'); g.addColorStop(1, `rgba(255,40,70,${.12 + .06 * Math.sin(T * 3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    pumpBanner(); drawMinimapTv(); updateAltitude();
    if (window.STARFALL_3D) { if (!window.STARFALL_3D.available) window.STARFALL_3D.init('stage3d','stage',document.body); if (window.STARFALL_3D.available) window.STARFALL_3D.render(S,(q,r)=>{const p=P(q,r);return {x:mc0.x+(p.x-cam.x)*cam.z,y:mc0.y+(p.y-cam.y)*cam.z};},{time:T,tileSize:size*cam.z}); }
  }

  /* ───────── state ingestion ───────── */
  let cosmosTvData=null,cosmosTvAt=0,cosmosTvBusy=false;
  /* 12.34.0: side column gone — cosmos data feeds only deck view 8,
     fetched lazily when that view is actually shown. */
  function updateCosmosTV(){
    if(BROADCAST||cosmosTvBusy||Date.now()-cosmosTvAt<5000)return;
    cosmosTvBusy=true;cosmosTvAt=Date.now();
    fetch('/api/universe',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(u=>{if(u){cosmosTvData=u;if(typeof tvView!=='undefined'&&tvView===8)renderViewDeck();}}).catch(()=>{}).finally(()=>cosmosTvBusy=false);
  }
  function onState(ns) {
    /* 12.36.0: socket + 5s REST poll dual path. A stale poll response
       must never rewind state (it replayed FX and flickered the map).
       Same game epoch: only accept stateSeq >= current. New epoch
       (new game / restart) always accepted and FX tracking resets. */
    if (S && ns && (ns.epoch || 0) === (S.epoch || 0) &&
        Number.isFinite(ns.stateSeq) && Number.isFinite(S.stateSeq) &&
        ns.stateSeq < S.stateSeq) return;
    if (S && ns && (ns.epoch || 0) !== (S.epoch || 0)) lastFx = 0;
    const old = S; S = ns; if (!old || old.turn !== ns.turn) lastActionT = T; // new cycle = action to frame
    vis = new Set(S.vis);
    if (window.StarfallNative && window.StarfallNative.gameStateReady) window.StarfallNative.gameStateReady();
    if (!old || !stat || W !== innerWidth) layout();
    const fresh = first ? [] : S.fx.filter(f => f.id > lastFx); lastFx = S.fxSeq;
    const explorerMove=fresh.filter(f=>f.type==='cameraEvent'&&f.event==='auto_explorer_move').slice(-1)[0];if(explorerMove){const pt=P(explorerMove.q,explorerMove.r);focus(pt.x,pt.y,1.8,3,false);}
    const destroyed = {}; fresh.forEach(f => { if (f.type === 'destroy' && f.id) destroyed[f.id] = f; });
    const moves = {}; fresh.forEach(f => { if (f.type === 'move') moves[f.id] = (moves[f.id] || 0) + 1; });
    const spawns = {}; fresh.forEach(f => { if (f.type === 'spawn' && f.id) spawns[f.id] = 1; });
    // fleets
    const ids = new Set(S.fleets.map(f => f.id));
    S.fleets.forEach(f => {
      let a = anims[f.id];
      const colr = f.owner === 'terran' ? PCOL[(S.players.find(x => x.id === f.playerId) || { color: 0 }).color] : FC[f.owner];
      if (!a) { a = anims[f.id] = { q: f.q, r: f.r, ang: f.owner === 'terran' ? 0 : Math.PI, path: [], pending: 0, hidden: !!spawns[f.id] }; }
      a.pending = moves[f.id] || 0; a.col = colr;
      if (!a.pending && !a.path.length && (a.q !== f.q || a.r !== f.r)) { a.path = [{ q: f.q, r: f.r }]; a.speed = 8; }
    });    for (const id in anims) { if (ids.has(id)) continue; const d = destroyed[id]; if (d && old) { const of = old.fleets.find(x => x.id === id); if (of) ghosts[id] = { kind: 'fleet', e: of, born: T }; else delete anims[id]; } else if (!ghosts[id]) delete anims[id]; }
    if (old) {
      old.colonies.forEach(c => { if (destroyed[c.id] && !S.colonies.some(x => x.id === c.id)) ghosts[c.id] = { kind: 'colony', e: c, born: T }; });
      old.strongholds.forEach(s => { if (destroyed[s.id] && !S.strongholds.some(x => x.id === s.id)) ghosts[s.id] = { kind: 'stronghold', e: s, born: T }; });
    }
    sysTiles = Object.entries(S.tiles).filter(([k, t]) => t.t === 'system' && t.s).map(([k, t]) => ({ ...SFx.parse(k), rich: t.r, kind: t.s.k }));
    skew = (S.serverTime || Date.now()) - Date.now();
    if (lastRecapId === null) lastRecapId = S.recap ? S.recap.id : 0;
    if (S.audio) applyAudio(S.audio);
    const chronicleEntry=(S.chronicle?.entries||[])[0]; if(chronicleEntry && $('ticker')) $('ticker').textContent=`GALACTIC CHRONICLE · CYCLE ${chronicleEntry.turn} · ${chronicleEntry.text}`;
    applySubwave(S.subwave);
    if (lastNarr === null) lastNarr = Math.max(0, (S.narrSeq || 0) - 1);
    (S.narr || []).slice().reverse().filter(n => n.id > lastNarr).forEach(n => { lastNarr = n.id; speak({ text: n.text, src: 'narr', id: n.id, waitFx: n.kind === 'live', who: n.kind === 'director' ? 'THE DIRECTOR' : 'NARRATOR', color: n.kind === 'director' ? '#d36bff' : '#63eaff' }); });
    fresh.filter(f => f.type === 'comms').forEach(f => { const F = S.factions.find(x => x.id === f.faction); speak({ text: f.text, src: 'faction', faction: f.faction, waitFx: true, who: (F ? F.name : 'THE SIGNAL').toUpperCase(), color: FC[f.faction] || '#fff' }); });
    fresh.forEach(f => fxQueue.push(f)); first = false;
    try { const home = galaxyById(0); if (home && window.STARFALL_SPACEFX && window.STARFALL_SPACEFX.setGalaxyTint) window.STARFALL_SPACEFX.setGalaxyTint(home.hue); } catch (_) {}
    statDirty = true; scheduleHud();
  }

  const TV_VIEWS=['GALAXY','EMPIRE','CITIES','CONSTRUCTION','RESEARCH','FLEETS','EXPLORATION','DIPLOMACY','LIVING COSMOS','CHRONICLE'];let tvView=0, deckOpen=false, joinManual=false;
  const safe=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // 12.28.0: broadcast picture is galaxy+HUD+narration, no deck.
  function renderViewDeck(){const root=$('tvViewDeck');if(!root)return;if(BROADCAST||!S||!deckOpen){setHTML('tvViewDeck','');return;} if(tvView===8)updateCosmosTV(); const me=S.players[0],cities=(S.colonies||[]).filter(c=>c.ownerPid),player=me||{},tech=player.researching&&player.techTree?.[player.researching],techPct=tech?Math.min(100,Math.round((player.research||0)/Math.max(1,tech.cost)*100)):0;let title=TV_VIEWS[tvView],body='';const row=(label,value,detail='')=>`<article class="tv-vrow"><b>${safe(label)}</b><strong>${safe(value)}</strong><small>${safe(detail)}</small></article>`,bar=(label,pct,detail)=>`<div class="tv-vbar"><div><b>${safe(label)}</b><strong>${Math.round(pct)}%</strong></div><i><em style="width:${Math.max(0,Math.min(100,pct))}%"></em></i><small>${safe(detail||'')}</small></div>`;
    if(tvView===0){const beast=(S.fleets||[]).find(f=>f.owner==='leviathan'&&f.hp>0),hostile=(S.fleets||[]).filter(f=>f.owner!=='terran'&&f.hp>0).length,gal=S.galactic||{};
      /* 12.34.0: former side-column intelligence (strategic pulse +
         operations ticker + Leviathan position) lives here now. */
      body=`<div class="tv-vgrid">${row('CYCLE',S.turn)}${row('CONCORD CITIES',cities.length)}${row('YOUR FLEETS',(S.fleets||[]).filter(f=>f.owner==='terran'&&(!me||f.playerId===me.id)&&f.hp>0).length)}${row('KNOWN SYSTEMS',Object.values(S.tiles||{}).filter(t=>t.t==='system'&&t.s).length)}${row('GALAXY STATUS',S.doom?.spawned?'LEVIATHAN AWAKE':'FRONTIER OPEN')}${row('GALACTIC SITUATION',hostile?`${hostile} CONTACTS TRACKED`:'SECTOR QUIET',`NON-PLAYER FLEETS ${hostile} · BEACONS ${(S.beacons||[]).length}`)}${row('LIVE GALACTIC OPERATIONS',`DIRECTOR PRESSURE ${gal.director?.pressure||0}/5`,`CONTRACTS ${(gal.activeContracts||[]).length} · EXPEDITIONS ${(gal.expeditions||[]).length} · CONVOYS ${(gal.convoys||[]).length}`)}${beast?row('VOID LEVIATHAN · ROAMING',`LIVE POSITION ${beast.q}, ${beast.r}`,'THE SIGNAL MADE FLESH'):''}</div><p class="tv-vhint">The galaxy map remains the shared command backdrop. Use ← / → to change views.</p>`;}
    if(tvView===1){const r=player.civ?.resources||{};body=`<div class="tv-vgrid">${['credits','alloys','crystals','food','influence'].map(k=>row(k.toUpperCase(),Math.floor(r[k]||0),`INCOME ${Math.floor(player.civ?.income?.[k]||0)} / CYCLE`)).join('')}${row('POPULATION',player.civ?.population||0)}${row('TERRITORY',player.civ?.territory||0,'CONTROLLED HEXES')}</div>`;}
    if(tvView===2){body=`<div class="tv-vgrid">${cities.map(c=>row(c.name,`POP ${c.pop} · TIER ${c.tier}`,`${(S.players.find(p=>p.id===c.ownerPid)||{}).name||'Concord'} · ${c.specialty||'balanced'} · ${c.buildings?.length||0} completed buildings`)).join('')||row('NO CITIES','Awaiting settlement')}</div>`;}
    if(tvView===3){body=`<div class="tv-vgrid">${cities.map(c=>{const q=c.queue?.[0];return q?bar(`${c.name} · ${q.name}`,(q.progress||0)/Math.max(1,q.required||1)*100,`CYCLE ${S.turn} · ${q.kind==='unit'?'UNIT':'BUILDING'} · ${q.progress||0}/${q.required||1} INDUSTRY`):row(c.name,'IDLE','No active production');}).join('')||row('PRODUCTION','No active cities')}</div>`;}
    if(tvView===4){const active=(S.players||[]).filter(p=>p.researching).map(p=>{const t=p.techTree?.[p.researching],pct=t?Math.min(100,(p.research||0)/Math.max(1,t.cost)*100):0;return t?bar(`${p.name} · ${t.name}`,pct,`${p.research||0} / ${t.cost} RP · ${Math.max(0,t.cost-(p.research||0))} REMAINING`):row(p.name,'RESEARCHING',p.researching);});body=active.join('')||`${row('RESEARCH','No active technology','Select a technology from a player controller.')}`;}
    if(tvView===5){const fs=(S.fleets||[]).filter(f=>f.owner==='terran'&&f.hp>0);body=`<div class="tv-vgrid">${fs.map(f=>row(f.name,`${f.q}, ${f.r}`,`${f.unitDesign||f.type} · MOVE ${f.mp}/${f.move} · ${(f.orders?.mode||'none').replaceAll('_',' ').toUpperCase()}`)).join('')||row('NO ACTIVE FLEETS','')}</div>`;}
    if(tvView===6){const fs=(S.fleets||[]).filter(f=>f.owner==='terran'&&f.hp>0);body=`<div class="tv-vgrid">${fs.map(f=>row(f.name,(f.orders?.mode||'none').replaceAll('_',' ').toUpperCase(),`POSITION ${f.q},${f.r} · ${f.orders?.mode==='auto_explore'?'AUTONOMOUS ROUTE ACTIVE':'AWAITING ORDERS'}`)).join('')||row('EXPLORATION','No active explorers')}</div>`;}
    if(tvView===7){body=`<div class="tv-vgrid">${(S.players||[]).map(p=>row(p.name,p.id===me?.id?'YOUR CIVILIZATION':`SCORE ${p.score||0}`,`CITIES ${p.civ?.cities||0} · ${p.ready?'CYCLE SUBMITTED':'COMMANDING'}`)).join('')}${(S.factions||[]).map(f=>row(f.name||f.id,`STANCE ${f.stance??'UNKNOWN'}`,f.say||'No current transmission')).join('')}</div>`;}
    if(tvView===8){const u=cosmosTvData||{};body=`<div class="tv-vgrid">${row('STARS',(u.stars||[]).length)}${row('LEVIATHANS',(u.leviathans||[]).length)}${row('DEVOURING',`${u.forces?.devouring||0}%`)}${row('RADIANCE',`${u.forces?.radiance||0}%`)}${row('UMBRAL',u.umbral?.unlocked?'GATEWAY ACTIVE':'UNLOCKED BY DISCOVERY')}</div>`;}
    if(tvView===9){body=`<div class="tv-vgrid">${(S.chronicle?.entries||[]).slice(0,8).map(e=>row(`CYCLE ${e.turn}`,e.text,e.kind||'GALACTIC CHRONICLE')).join('')|| (S.log||[]).slice(0,8).map(e=>row(`CYCLE ${e.turn}`,e.text,e.kind||'EVENT')).join('')||row('CHRONICLE','Awaiting discoveries')}</div>`;}
    setHTML('tvViewDeck',`<div class="tv-vdeck-head deck-head"><span>${String(tvView+1).padStart(2,'0')} / 10</span><b>${title}</b><small>◀ PREVIOUS · NEXT ▶</small><button type="button" class="deck-close" id="deckClose" aria-label="Close information deck">✕</button></div><div class="tv-vdeck-content">${body}</div><div class="tv-vdeck-foot">REMOTE ← → CHANGE VIEW · BACK CLOSES <span>${TV_VIEWS.map((v,i)=>i===tvView?'●':'○').join(' ')}</span></div>`);const dc=$('deckClose');if(dc)dc.onclick=()=>{deckOpen=false;document.getElementById('railDeck')?.setAttribute('aria-expanded','false');renderViewDeck();};}
  addEventListener('keydown',e=>{if(!deckOpen)return;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||e.target?.matches?.('input,textarea,select,[contenteditable=true]'))return;if(mmFocused||(document.activeElement&&['minimapBtn','railView','railDeck','railJoin','railLegend','railHud','dispBtn'].includes(document.activeElement.id)))return;e.preventDefault();if(e.key==='ArrowLeft'||e.key==='ArrowUp')tvView=(tvView+9)%10;else tvView=(tvView+1)%10;renderViewDeck();});

  socket.on('state', onState);

  // Socket.IO is the primary live transport. Poll the read-only public state
  // endpoint as a recovery path for TV browsers where the socket handshake or
  // initial state event is blocked. This endpoint exposes the same public,
  // fog-of-war-aware state used by the shared TV view.
  let broadcastPollBusy = false;
  async function pollBroadcastState() {
    if (broadcastPollBusy || document.visibilityState === 'hidden') return;
    broadcastPollBusy = true;
    try {
      const response = await fetch('/api/broadcast/state', {
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const payload = await response.json();
      if (payload && payload.ok && payload.state) onState(payload.state);
    } catch (err) {
      console.warn('STARFALL shared-view state poll failed:', err);
    } finally {
      broadcastPollBusy = false;
    }
  }
  pollBroadcastState();
  setInterval(pollBroadcastState, 5000);
  socket.on('connect_error', err => console.warn('STARFALL TV socket unavailable; REST state fallback active.', err));

  { const db = document.getElementById('dispBtn'), dp = document.getElementById('dispPanel');
    if (db && dp) { db.addEventListener('click', () => { clearTimeout(dispFlashT); dp.classList.toggle('open'); updateDispChip(); }); document.getElementById('dispGfx').addEventListener('click', cycleGfx); document.getElementById('dispPal').addEventListener('click', cyclePal); document.getElementById('dispTxt').addEventListener('click', cycleText); const dv = document.getElementById('dispView'); if (dv) dv.addEventListener('click', cycleView);
      const dd = document.getElementById('dispDetail');
      const syncDetail = () => { if (dd) { const on = !!(window.STARFALL_3D && window.STARFALL_3D.effective); dd.textContent = 'DETAIL: ' + (on ? 'DIORAMA' : 'FLAT'); dd.setAttribute('aria-pressed', String(on)); } };
      if (dd) dd.addEventListener('click', () => { const d3 = window.STARFALL_3D; if (!d3) return; if (!d3.available) d3.init('stage3d', 'stage', document.body); d3.setDetail(d3.detail === 'diorama' ? 'flat' : 'diorama'); syncDetail(); updateDispChip(); });
      syncDetail();
      const dcx = document.getElementById('dispClose'); if (dcx) dcx.addEventListener('click', () => { dp.classList.remove('open'); document.getElementById('dispBtn')?.focus(); }); }
    /* 12.34.0 edge rails: icon buttons, labels on focus/hover, D-pad
       focusable. Broadcast hides the rail entirely (broadcast.css). */
    const rv = document.getElementById('railView'); if (rv) rv.addEventListener('click', cycleView);
    const rd = document.getElementById('railDeck'); if (rd) rd.addEventListener('click', () => { if (!deckOpen) deckOpen = true; else tvView = (tvView + 1) % 10; rd.setAttribute('aria-expanded', String(deckOpen)); renderViewDeck(); });
    const rj = document.getElementById('railJoin');
    const syncJoin = () => { const lb = $('lobby'); if (lb) { lb.classList.toggle('manual', joinManual); if (joinManual) lb.classList.add('on'); else if (S && S.players.length) lb.classList.remove('on'); } if (rj) rj.setAttribute('aria-pressed', String(joinManual)); };
    if (rj) rj.addEventListener('click', () => { joinManual = !joinManual; syncJoin(); });
    const lc = document.getElementById('lobbyClose'); if (lc) lc.addEventListener('click', () => { joinManual = false; syncJoin(); });
    const rh = document.getElementById('railHud'); if (rh) rh.addEventListener('click', () => { const hidden = document.body.classList.toggle('hud-hidden'); rh.setAttribute('aria-pressed', String(hidden)); const lbl = rh.querySelector('.rail-lbl'); if (lbl) lbl.textContent = hidden ? 'SHOW HUD' : 'HIDE HUD'; });
    const rl = document.getElementById('railLegend'); if (rl) rl.addEventListener('click', () => { const lg = document.getElementById('unitLegend'); if (lg) lg.classList.toggle('rail-hidden'); });
    const mmBtn = document.getElementById('minimapBtn');
    if (mmBtn && mmBtn.addEventListener) {
      const mmSyncLbl = () => { const l = document.getElementById('minimapLbl'); if (l) l.textContent = mmAiming ? 'UNIVERSE · AIMING — OK JUMP · BACK EXIT' : 'UNIVERSE · OK AIM'; mmBtn.classList.toggle('aiming', mmAiming); mmBtn.setAttribute('aria-pressed', String(mmAiming)); };
      mmBtn.addEventListener('focus', () => { mmFocused = true; if (!mmCursor) { const v = mmViewport(); mmCursor = { x: v.x + v.w / 2, y: v.y + v.h / 2 }; } mmSyncLbl(); drawMinimapTv(true); });
      mmBtn.addEventListener('blur', () => { mmFocused = false; mmAiming = false; mmSyncLbl(); drawMinimapTv(true); });
      mmBtn.addEventListener('click', e => {
        if (BROADCAST) return;
        const r = mmBtn.getBoundingClientRect ? mmBtn.getBoundingClientRect() : null;
        if (r && r.width && e && e.clientX != null) minimapJump((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        else if (mmCursor) minimapJump(mmCursor.x, mmCursor.y);
      });
      mmBtn.addEventListener('keydown', e => {
        if (BROADCAST || !e) return;
        if (!mmAiming) return; /* not aiming: arrows/OK handled by global D-pad nav (arrows leave, OK enters aim) */
        const step = e.shiftKey ? .12 : .045;
        if (!mmCursor) { const v = mmViewport(); mmCursor = { x: v.x + v.w / 2, y: v.y + v.h / 2 }; }
        if (e.key === 'ArrowLeft') mmCursor.x = Math.max(0, mmCursor.x - step);
        else if (e.key === 'ArrowRight') mmCursor.x = Math.min(1, mmCursor.x + step);
        else if (e.key === 'ArrowUp') mmCursor.y = Math.max(0, mmCursor.y - step);
        else if (e.key === 'ArrowDown') mmCursor.y = Math.min(1, mmCursor.y + step);
        else if (e.key === 'Enter' || e.key === ' ' || e.key === 'OK') { e.preventDefault && e.preventDefault(); mmAiming = false; mmSyncLbl(); minimapJump(mmCursor.x, mmCursor.y); document.getElementById('railView')?.focus(); return; }
        else return;
        e.preventDefault && e.preventDefault(); drawMinimapTv(true);
      });
      window.__mmAim = v => { mmAiming = !!v; mmSyncLbl(); drawMinimapTv(true); return mmAiming; };
    }
    addEventListener('keydown', e => { if (e.target && e.target.matches && e.target.matches('input,textarea,select')) return; const k = String(e.key).toLowerCase(); if (k === 'g') cycleGfx(); else if (k === 'p') cyclePal(); else if (k === 't') cycleText(); else if (k === 'm') cycleView(); });
    /* 12.36.4 Shield remote: nothing was focused on load, so D-pad/OK did
       nothing visible and settings were unreachable (Karl). Deterministic
       focus: rail on load, arrows walk rail -> minimap -> display panel,
       OK clicks (native button), Escape/Back closes the panel. */
    const railIds = ['railView', 'railDeck', 'dispBtn', 'railJoin', 'railLegend', 'railHud'];
    const panelIds = ['dispGfx', 'dispPal', 'dispTxt', 'dispView', 'dispDetail', 'dispClose'];
    const focusId = id => { const el = document.getElementById(id); if (el && el.focus) { el.focus(); return true; } return false; };
    const activeId = () => document.activeElement && document.activeElement.id;
    setTimeout(() => { if (typeof document === 'undefined') return; if (!railIds.includes(activeId()) && activeId() !== 'minimapBtn') focusId('railView'); }, 400);
    addEventListener('keydown', e => {
      if (BROADCAST || !e || (e.target && e.target.matches && e.target.matches('input,textarea,select'))) return;
      const key = e.key, cur = activeId(), panelOpen = dp && dp.classList && dp.classList.contains('open');
      if (key === 'Escape' || key === 'Backspace' || key === 'GoBack') {
        if (cur === 'minimapBtn' && mmAiming) { e.preventDefault(); window.__mmAim(false); }
        else if (ovCurrent) { e.preventDefault(); dismissOverlay(); }
        else if (panelOpen) { e.preventDefault(); dp.classList.remove('open'); focusId('dispBtn'); }
        else if (deckOpen) { e.preventDefault(); deckOpen = false; document.getElementById('railDeck')?.setAttribute('aria-expanded', 'false'); renderViewDeck(); focusId('railDeck'); }
        else if (joinManual) { e.preventDefault(); joinManual = false; const lb = $('lobby'); if (lb) { lb.classList.remove('manual'); if (S && S.players.length) lb.classList.remove('on'); } document.getElementById('railJoin')?.setAttribute('aria-pressed', 'false'); focusId('railJoin'); }
        else if (cur === 'minimapBtn') { e.preventDefault(); focusId('railView'); }
        return;
      }
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(key)) return;
      if (!railIds.includes(cur) && !panelIds.includes(cur) && cur !== 'minimapBtn') {
        e.preventDefault(); focusId('railView'); return; // first remote press lands on the menu
      }
      if (panelOpen && panelIds.includes(cur)) {
        const i = panelIds.indexOf(cur);
        if (key === 'ArrowRight' || key === 'ArrowDown') { e.preventDefault(); focusId(panelIds[(i + 1) % panelIds.length]); }
        else if (key === 'ArrowLeft' || key === 'ArrowUp') { e.preventDefault(); focusId(panelIds[(i + panelIds.length - 1) % panelIds.length]); }
        return;
      }
      if (railIds.includes(cur)) {
        const i = railIds.indexOf(cur);
        if (key === 'ArrowDown') { e.preventDefault(); focusId(railIds[(i + 1) % railIds.length]); }
        else if (key === 'ArrowUp') { e.preventDefault(); focusId(railIds[(i + railIds.length - 1) % railIds.length]); }
        else if (key === 'ArrowRight') { e.preventDefault(); focusId('minimapBtn'); }
        else if (key === 'Enter' && cur === 'dispBtn' && !panelOpen) { setTimeout(() => focusId('dispGfx'), 50); }
      } else if (cur === 'minimapBtn' && !mmAiming) {
        e.preventDefault();
        if (key === 'Enter' || key === ' ') window.__mmAim(true); /* OK enters aim; arrows aim, OK jumps+exits, Back exits */
        else focusId('railView'); /* any arrow leaves the minimap — never trapped (Karl Shield) */
      }
    }, true);
    applyPrefs(); }
  socket.on('cursor', c => { cursors[c.pid] = { ...c, t: Date.now() }; });
  addEventListener('resize', () => { if (S) layout(); });

  /* ───────── banners / toasts: ONE overlay card at a time (12.39.0) ─────────
     Karl videos: WARP LANES banner + tech unlock + Galactic Chronicle stacked
     over the map. banner/tech/achievement/recap now share one queue; each
     auto-dismisses, X / Back / Escape / click dismisses early, and the queue
     pauses while council/surge/victory (state overlays) own the screen. */
  const OV_EL = { banner: 'banner', tech: 'techToast', ach: 'achToast', recap: 'recap' };
  function ovBlocked() {
    return !!((S && (S.council && councilHiddenKey !== (S.council.title + '|' + S.turn))) ||
      (S && S.surge && surgeHiddenId !== S.surge.id) ||
      (S && (S.phase === 'victory' || S.phase === 'defeat')));
  }
  function ovPaintQueue() { const q = $('ovQueue'); if (q) q.textContent = bannerQ.length ? `+${bannerQ.length} MORE` : ''; }
  function dismissOverlay() {
    if (!ovCurrent) return false;
    if (Date.now() - ovShownAt < 400) return false; /* same tap must not dismiss the next queued card */
    clearTimeout(ovTimer); const el = $(OV_EL[ovCurrent.kind || 'banner']);
    if (el) el.classList.remove('show');
    ovCurrent = null; bannerBusy = false; ovPaintQueue(); pumpBanner(); return true;
  }
  function pumpBanner() {
    ovPaintQueue();
    if (bannerBusy || ovCurrent || !bannerQ.length || ovBlocked()) return;
    const b = bannerQ.shift(), kind = b.kind || 'banner', el = $(OV_EL[kind]);
    if (!el) return;
    ovCurrent = b; bannerBusy = true; ovShownAt = Date.now(); ovPaintQueue();
    if (kind === 'banner') {
      if (!b.small) snd('banner'); el.style.setProperty('--c', b.color || '#63eaff');
      $('bText').textContent = b.text; $('bSub').textContent = b.sub || ''; el.classList.toggle('small', !!b.small);
      if (b.doom && document.body.animate) document.body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,3px)' }, { transform: 'translate(8px,-3px)' }, { transform: 'translate(0,0)' }], { duration: 500, iterations: 3 });
    } else if (kind === 'tech') { $('ttName').textContent = String(b.name || '').toUpperCase(); $('ttDesc').textContent = b.desc || ''; }
    else if (kind === 'ach') { $('atName').textContent = b.title || ''; $('atDesc').textContent = b.desc || ''; }
    else if (kind === 'recap') {
      const r = b.recap, inc = r.income || {};
      setText('rcTitle', `CYCLE ${r.turn} COMPLETE`);
      setHTML('rcMvp', r.mvp ? `⭐ <b>MVP: ${esc(r.mvp.name)}</b> — ${esc(r.mvp.why)}` : '⭐ A quiet cycle. No heroes — yet.');
      setHTML('rcLines', (r.lines || []).slice(0, 4).map(l => `<li>${esc(l)}</li>`).join(''));
      setHTML('rcInc', `<span>₡ <b>${inc.credits >= 0 ? '+' : ''}${inc.credits || 0}</b></span><span>ALLOYS <b>+${inc.alloys || 0}</b></span><span>FOOD <b>${inc.food >= 0 ? '+' : ''}${inc.food || 0}</b></span><span>RESEARCH <b>+${inc.research || 0}</b></span><span>THREATS NEAR <b style="color:${r.threats ? '#ff647f' : '#6cf0bc'}">${r.threats}</b></span>`);
      snd('ok');
    }
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    const dur = kind === 'recap' ? 5200 : kind === 'banner' ? (b.small ? 1700 : 2500) : 3300;
    ovTimer = setTimeout(dismissOverlay, dur);
  }
  function showTech(fx) { bannerQ.push({ kind: 'tech', name: fx.name, desc: fx.desc }); pumpBanner(); }
  /* X / click dismiss + council/surge local hide (state overlays) */
  document.querySelectorAll('[data-ov-close]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); dismissOverlay(); }));
  ['banner', 'techToast', 'achToast', 'recap'].forEach(id => { const el = $(id); if (el) el.addEventListener('click', dismissOverlay); });
  { const cc = $('councilClose'); if (cc) cc.addEventListener('click', () => { if (S && S.council) councilHiddenKey = S.council.title + '|' + S.turn; $('council').classList.remove('on'); pumpBanner(); }); }
  { const sc = $('surgeClose'); if (sc) sc.addEventListener('click', () => { if (S && S.surge) surgeHiddenId = S.surge.id; $('surgeTv').classList.remove('on'); pumpBanner(); }); }

  /* ───────── surge minigame overlay ───────── */
  function renderSurge() {
    const el = $('surgeTv'), sg = S && S.surge; if (!sg || surgeHiddenId === sg.id) { el.classList.remove('on'); if (!sg) { sgPhase = ''; sgLive = null; surgeHiddenId = null; } return; }
    el.classList.add('on'); if (sgLive && sgLive.id !== sg.id) sgLive = null;
    const now = Date.now() + skew, prog = sgLive ? sgLive.progress : sg.progress, per = sgLive ? sgLive.per : sg.per, holders = sgLive ? sgLive.holders : sg.holders;
    const done = sg.status === 'done', phase = done ? 'done' : now < sg.startAt ? 'count' : 'live';
    $('sgKind').textContent = sg.kind === 'lance' ? 'LEVIATHAN ENCOUNTER' : 'EMERGENCY'; $('sgTitle').textContent = sg.title; $('sgDesc').textContent = sg.desc;
    const pct = Math.min(100, Math.round(prog / sg.need * 100)); $('sgFill').style.width = pct + '%'; $('sgPct').textContent = pct + '%' + (sg.variant === 'hold' && phase === 'live' ? `  ·  HOLDING ${holders}/${sg.holdNeed}` : '');
    if (phase === 'count') { const n = Math.ceil((sg.startAt - now) / 1000); $('sgCount').textContent = n > 0 ? n : 'GO!'; if (n !== sgLastCount) { sgLastCount = n; if (window.SFX) SFX.play('vote'); } }
    else if (phase === 'live') { const left = Math.max(0, Math.ceil((sg.endAt - now) / 1000)); $('sgCount').textContent = sg.variant === 'sync' ? '' : left; }
    else $('sgCount').textContent = '';
    if (phase !== sgPhase) { if (phase === 'live' && window.SFX) SFX.play('banner'); sgPhase = phase; }
    const challenge=sgLive?.challenge||sg.challenge;
    setHTML('sgBeats', challenge ? `<div class="tv-challenge-prompt">${esc(challenge.prompt)}</div><div class="tv-challenge-next">${sg.variant==='strategy'?'CAPTAINS VOTE ON THEIR PHONES':'PLAY ON YOUR PHONE · '+esc((challenge.howto||'').toUpperCase())}</div><div class="tv-challenge-steps">${Array.from({length:challenge.length},(_,i)=>`<i class="${i<(challenge.step||0)?'done':i===(challenge.step||0)?'next':''}"></i>`).join('')}</div><small>TEAM ${prog}/${sg.need} · ERRORS ${challenge.errors||0}</small>` : sg.variant === 'sync' ? sg.beats.map((b, i) => { const nxt = sg.beats.findIndex(x => x > now - 200); return `<i class="${now >= b - 100 && now < b + 250 ? 'on' : i === nxt && phase !== 'done' ? 'next' : ''}"></i>`; }).join('') : '');
    const mx = Math.max(1, ...Object.values(per));
    setHTML('sgPlayers', S.players.map(p => `<div class="sgp"><b><span style="color:${PCOL[p.color]}">${esc(p.name)}</span><span>${per[p.id] || 0}</span></b><div class="bar"><i style="width:${(per[p.id] || 0) / mx * 100}%;background:${PCOL[p.color]}"></i></div></div>`).join(''));
    const r = sg.result; setHTML('sgResult', r ? `<span style="color:${r.tier === 'fail' ? '#ff647f' : '#6cf0bc'}">${r.tier === 'fail' ? 'SURGE FAILED' : r.tier === 'perfect' ? 'PERFECT SURGE' : r.tier === 'success' ? 'SURGE SUCCESS' : 'PARTIAL SURGE'} · ${r.ratio}%</span><small>${esc(r.text)}${r.mvp ? ' MVP: ' + esc(r.mvp) : ''}</small>` : '');
  }
  setInterval(() => { if (S && S.surge) renderSurge(); }, 150);
  /* ───────── cycle recap card ───────── */
  function maybeRecap() {
    if (!S || !S.recap || S.recap.id === lastRecapId || S.surge || fxQueue.length > 1 || curFx) return;
    lastRecapId = S.recap.id;
    bannerQ.push({ kind: 'recap', recap: S.recap }); pumpBanner();
  }
  setInterval(maybeRecap, 700);
  /* ───────── HUD ─────────
     12.34.0 Phase 6 perf: DOM writes are diffed (setText/setHTML write
     only on change) and hud() is throttled/coalesced — a burst of state
     emits costs one HUD pass, never an innerHTML rebuild per emit. */
  const hudCache = new Map();
  function setText(id, txt) { const v = String(txt); if (hudCache.get(id) === v) return; hudCache.set(id, v); const el = $(id); if (el) el.textContent = v; }
  function setHTML(id, html) { const k = 'html:' + id; if (hudCache.get(k) === html) return; hudCache.set(k, html); const el = $(id); if (el) el.innerHTML = html; }
  let lastHudAt = 0, hudPending = false, lastHudTurn = -1;
  function scheduleHud() {
    if (S && S.turn !== lastHudTurn) { lastHudTurn = S.turn; lastHudAt = Date.now(); hud(); return; } /* cycle change is never delayed */
    const now = Date.now(), wait = 120 - (now - lastHudAt);
    if (wait <= 0) { lastHudAt = now; hud(); return; }
    if (hudPending) return;
    hudPending = true;
    setTimeout(() => { hudPending = false; lastHudAt = Date.now(); if (S) hud(); }, wait);
  }
  const prevRes = {}; let typed = '', typeTimer = null, shownLog = new Set();
  const fmt = n => Math.floor(n).toLocaleString();
  function hud() {
    const E = S.empire, inc = E.income || {};
    setText('turn', String(S.turn).padStart(2, '0')); renderViewDeck();
    setHTML('captainChips', S.players.map(p => `<span class="cap-chip" style="--c:${PCOL[p.color]}"><i></i>${esc(p.name)}<b>${p.civ?.score ?? p.score ?? 0}</b>${p.ready ? '<em>✓</em>' : ''}</span>`).join(''));
    setText('eraName', String(S.players[0]?.pacing?.era?.name || S.players[0]?.civ?.era?.name || 'Frontier Age').toUpperCase());
    const items = [['CREDITS', 'credits', '#ffd166', '₡'], ['ALLOYS', 'alloys', '#ff9a3d', ''], ['CRYSTALS', 'crystals', '#63eaff', ''], ['FOOD', 'food', '#6cf0bc', ''], ['RESEARCH', 'progress', '#b28bff', ''], ['INFLUENCE', 'influence', '#8fb4ff', '']];
    const allRp = S.players.reduce((n, p) => n + p.research, 0), rpIncome = S.players.reduce((n, p) => n + p.researchIncome, 0);
    setHTML('resources', items.map(([n, k, c, p]) => { const key = k === 'progress' ? 'research' : k, value = k === 'progress' ? allRp : E[k], d = k === 'progress' ? rpIncome : (inc[key] || 0); return `<div class="res" id="res-${k}" style="--c:${c}"><small>${k === 'progress' ? 'CAPTAIN RP' : n}</small><b>${p}${fmt(value)}</b><i class="${d >= 0 ? 'up' : 'down'}">${d ? (d > 0 ? '+' : '') + d : ''}</i></div>`; }).join(''));
    items.forEach(([n, k]) => { const value = k === 'progress' ? allRp : E[k]; if (prevRes[k] !== undefined && prevRes[k] !== Math.floor(value)) { const el = $('res-' + k); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } prevRes[k] = Math.floor(value); });
    const dm = S.doom, dEl = $('doom'); dEl.classList.toggle('awake', dm.spawned);
    setText('doomLabel', dm.spawned ? (dm.defeated ? 'THE LEVIATHAN IS SLAIN' : 'THE LEVIATHAN HUNTS') : 'THE SIGNAL AWAKENS');
    { const w = (dm.spawned ? 100 : Math.round((1 - dm.left / Math.max(1, dm.turn)) * 100)) + '%'; if (hudCache.get('doomW') !== w) { hudCache.set('doomW', w); $('doomFill').style.width = w; } }
    setText('doomNum', dm.spawned ? (dm.defeated ? 'SLAIN' : 'AWAKE') : `${dm.left} CYCLES`);
    /* Bottom-right cluster: who's holding the turn (TV END TURN mirror). */
    { const waiting = S.players.filter(pl => !pl.ready && !pl.down).map(pl => pl.name);
      setText('turnState', !S.players.length ? 'AWAITING CAPTAINS'
        : waiting.length ? `END TURN · WAITING: ${waiting.join(', ').toUpperCase()}`
        : 'END TURN · ALL CAPTAINS READY ✓'); }
    drawMinimapTv(); updateAltitude();
    /* 12.34.0: legacy side column removed from DOM and code — its
       information lives in the top bar, captain chips, view deck
       (rail/arrow keys) and narration/ticker. No per-emit rebuild. */
    // narration
    setText('headline', S.headline || 'STARFALL');
    if (S.story !== typed) { typed = S.story; clearInterval(typeTimer); const el = $('story'); let i = 0; document.body.classList.add('narr-live'); typeTimer = setInterval(() => { i += 3; el.textContent = typed.slice(0, i); if (i >= typed.length) { clearInterval(typeTimer); document.body.classList.remove('narr-live'); } }, 22); }
    // ticker
    const tk = $('ticker'), fresh = S.log.filter(l => l.kind !== 'join' && l.kind !== 'gm').slice(0, 5).reverse();
    fresh.forEach(l => { const id = l.t + l.text; if (shownLog.has(id)) return; shownLog.add(id); const d = document.createElement('div'); d.className = 'tk ' + l.kind; d.textContent = l.text; tk.appendChild(d); setTimeout(() => d.classList.add('tk-old'), 6500); setTimeout(() => d.remove(), 8500); /* 12.39.0 chronicle ticker compact */ });
    for (let i = 0; i < 6 && tk.children.length > 3; i++) tk.removeChild(tk.firstChild); /* bounded: harness removeChild stub */ if (shownLog.size > 200) shownLog = new Set([...shownLog].slice(-50));
    // overlays
    const lobby = !S.players.length;
    /* 12.37.0: join QR banners removed. The join overlay shows only
       before anyone has joined, or when JOIN is pressed (click-button
       join); it never persists over the map during play. */
    $('lobby').classList.toggle('on', lobby || joinManual);
    $('lobby').classList.toggle('manual', joinManual);
    setText('slots', `${S.players.length} / 6 CAPTAINS`);
    const setTag = (id, on, txt, err) => { const el = $(id); el.classList.toggle('on', !!on); el.classList.toggle('err', !!err); if (on) el.textContent = txt; };
    setTag('quickTag', S.mode === 'quick', '⚡ QUICK PLAY');
    setTag('traitorTag', S.traitorMode && S.traitorMode.on, S.traitorMode && S.traitorMode.exposed ? `🕵 TRAITOR EXPOSED: ${S.traitorMode.who}` : S.traitorMode && S.traitorMode.assigned ? '🕵 A TRAITOR HIDES AMONG YOU' : '🕵 TRAITOR HUNT');
    setTag('haTag', S.ha && S.ha.enabled, S.ha && S.ha.ok === false ? '💡 LIGHTS: ERROR' : '💡 LIGHT SHOW', S.ha && S.ha.ok === false);
    renderSurge();
    const cEl = $('council');
    if (S.council && councilHiddenKey !== (S.council.title + '|' + S.turn)) { cEl.classList.add('on'); setText('cTitle', S.council.title); setText('cText', S.council.text); const mx = Math.max(0, ...S.council.options.map(o => o.voters.length)); setHTML('cOpts', S.council.options.map(o => `<div class="copt ${mx && o.voters.length === mx ? 'lead' : ''}"><b>${esc(o.label)}</b><span>${esc(o.desc)}</span><div class="vd">${o.voters.map(pid => { const pl = S.players.find(x => x.id === pid); return `<i style="color:${PCOL[pl ? pl.color : 0]}"></i>`; }).join('')}</div></div>`).join('')); } else cEl.classList.remove('on');
    $('paused').classList.toggle('on', !!S.paused); $('thinking').classList.toggle('on', !!(S.aiStatus && S.aiStatus.thinking));
    const v = $('victory'), done = S.phase === 'victory' || S.phase === 'defeat'; v.classList.toggle('on', done);
    if (done && lastPhase === 'play' && window.SFX) { SFX.play(S.phase === 'defeat' ? 'defeat' : 'victory'); if (window.SFX) SFX.setMood(S.phase === 'defeat' ? 'tense' : 'calm'); }
    lastPhase = S.phase;
    if (done && S.reveal) { const R = S.reveal; setHTML('vReveal', `<h4>SECRET OBJECTIVES</h4>` + R.missions.map(m => `<div>${esc(m.name)} — ${esc(m.title)} ${m.done ? '✅' : m.failed ? '❌' : '…'}</div>`).join('') + (S.traitorMode && S.traitorMode.on ? `<h4>THE TRAITOR</h4><div>${R.traitor ? esc(R.traitor) + (R.exposed ? ' — exposed by the crew' : ' — never caught') : 'No traitor was chosen.'}</div>` : '')); } else setHTML('vReveal', '');
    if (done) { const rows = S.players.slice().sort((a, b) => b.score - a.score); setHTML('vStats', '<div class="vrow h"><span></span><span>CAPTAIN</span><span>KILLS</span><span>COLONIES</span><span>DAMAGE</span><span>SCORE</span></div>' + rows.map((p, i) => `<div class="vrow ${i === 0 ? 'mvp' : ''}"><span>${i === 0 ? '★' : i + 1}</span><span>${esc(p.name)} · ${p.class}</span><span>${p.kills}</span><span>${p.founded}</span><span>${p.dmg}</span><span class="pt">${p.score}</span></div>`).join('')); }
    if (done && S.victory) { setText('vSmall', S.phase === 'defeat' ? 'CAMPAIGN OVER' : 'CAMPAIGN COMPLETE'); setText('vTitle', S.victory.title); setText('vText', S.victory.text); v.style.setProperty('--vc', S.phase === 'defeat' ? '#ff647f' : '#6cf0bc'); }
  }

  /* 12.34.0: command-loop side card removed with the legacy column;
     era/goal/race live on phones + view deck. */

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  fetch('/api/join-url').then(r => r.json()).then(d => { $('lobbyUrl').textContent = d.url.replace(/^https?:\/\//, ''); }).catch(() => { });
  // Initialize the canvas and lobby before the first socket/REST state arrives.
  layout();
  $('lobby')?.classList.add('on');
  requestAnimationFrame(frame);
  window.__tvBack = () => { const cur = document.activeElement && document.activeElement.id;
      if (mmAiming) { window.__mmAim(false); return true; }
      if (cur === 'minimapBtn') { document.getElementById('railView')?.focus(); return true; }
      if (ovCurrent) { dismissOverlay(); return true; }
      const dp2 = document.getElementById('dispPanel'); if (dp2 && dp2.classList.contains('open')) { dp2.classList.remove('open'); document.getElementById('dispBtn')?.focus(); return true; }
      if (deckOpen) { deckOpen = false; document.getElementById('railDeck')?.setAttribute('aria-expanded', 'false'); renderViewDeck(); document.getElementById('railDeck')?.focus(); return true; }
      if (joinManual) { joinManual = false; const lb = $('lobby'); if (lb) { lb.classList.remove('manual'); if (S && S.players.length) lb.classList.remove('on'); } document.getElementById('railJoin')?.focus(); return true; }
      return false; };
    window.__tv = { get state() { return S; }, anims, fxQueue, minimapJump, drawMinimapTv, get mmCursor() { return mmCursor; }, get mmAiming() { return mmAiming; }, get cam() { return cam; }, bannerQ, pumpBanner, dismissOverlay, showTech, get ovCurrent() { return ovCurrent; } };
})();

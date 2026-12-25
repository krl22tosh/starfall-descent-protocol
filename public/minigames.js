/* STARFALL 12.28.0 — surge mini-games as actual games (Karl: "make them
   actual games not just buttons to press"). Three reusable canvas mechanics
   cover the six surge variants; how well you play drives hit/miss beats into
   the existing server surge contract (progress/per/errors/team/rewards):
     needle — reactor, weapons: tap when the sweeping needle is in the zone
     lanes  — navigation, boarding: steer between lanes, dodge the hazards
     tune   — decryption, repair: drag to match the drifting signal, hold lock
   Touch + mouse + keyboard. No external assets. */
(() => {
  'use strict';
  const MECHANICS = {
    reactor: 'needle', weapons: 'needle',
    navigation: 'lanes', boarding: 'lanes',
    decryption: 'tune', repair: 'tune'
  };
  const HOWTO = {
    needle: 'TAP when the needle is inside the glowing zone. Each hit shrinks the zone and speeds the sweep.',
    lanes: 'TAP LEFT / RIGHT (or swipe) to change lanes. Dodge every hazard — each one you clear scores.',
    tune: 'DRAG to match the signal wave. Hold the lock inside the band to score; the signal keeps drifting.'
  };
  const THEME = {
    reactor: { a: '#ff9a3d', b: '#ff647f', label: 'CORE TEMPERATURE', zone: 'STABLE BAND' },
    weapons: { a: '#63eaff', b: '#b28bff', label: 'LANCE CHARGE', zone: 'FIRE WINDOW' },
    navigation: { a: '#63eaff', b: '#ffd166', label: 'DEBRIS FIELD', hazard: '◆' },
    boarding: { a: '#6cf0bc', b: '#ff9a3d', label: 'SECURITY SWEEP', hazard: '⬟' },
    decryption: { a: '#b28bff', b: '#63eaff', label: 'PRECURSOR SIGNAL', lock: 'DECODE LOCK' },
    repair: { a: '#6cf0bc', b: '#ffd166', label: 'POWER FREQUENCY', lock: 'REPAIR LOCK' }
  };

  /* Pure scoring helpers (unit-tested). */
  const needleHit = (pos, zone) => pos >= zone.lo && pos <= zone.hi;
  const laneCollides = (shipLane, shipY, ob) => ob.lane === shipLane && Math.abs(ob.y - shipY) < 0.055;
  const tuneInBand = (value, target, band) => Math.abs(value - target) <= band;

  function createGame(variant, opts = {}) {
    const mechanic = MECHANICS[variant];
    if (!mechanic) return null;
    const theme = THEME[variant] || THEME.reactor;
    const onHit = opts.onHit || (() => {}), onMiss = opts.onMiss || (() => {});
    const rng = opts.rng || Math.random;
    let canvas = null, ctx = null, raf = 0, last = 0, live = false, dead = false, lastBeat = 0;
    const S = { t: 0, hits: 0, misses: 0, flash: 0, flashOk: true, msg: '' };

    /* needle state */
    const needle = { pos: 0, dir: 1, speed: 0.85, zone: { lo: 0.55, hi: 0.8 } };
    const newZone = () => {
      const w = Math.max(0.09, 0.25 - S.hits * 0.016), lo = 0.05 + rng() * (0.9 - w);
      needle.zone = { lo, hi: lo + w };
    };
    /* lanes state */
    const lanes = { ship: 1, obs: [], spawnT: 0, invuln: 0, speed: 0.34 };
    /* tune state */
    const tune = { value: 0.5, target: 0.3 + rng() * 0.4, drift: 0.05, lock: 0, band: 0.07, lostT: 0, dragging: false };

    function beat(ok, msg) {
      const now = performance.now();
      if (!live || now - lastBeat < 240) return;
      lastBeat = now; S.flash = 0.35; S.flashOk = ok; S.msg = msg || (ok ? 'HIT!' : 'MISS');
      if (ok) { S.hits++; onHit(); } else { S.misses++; onMiss(); }
    }

    function step(dt) {
      S.t += dt; S.flash = Math.max(0, S.flash - dt);
      if (mechanic === 'needle') {
        needle.pos += needle.dir * needle.speed * dt;
        if (needle.pos > 1) { needle.pos = 1; needle.dir = -1; }
        if (needle.pos < 0) { needle.pos = 0; needle.dir = 1; }
      } else if (mechanic === 'lanes') {
        lanes.invuln = Math.max(0, lanes.invuln - dt);
        if (live) {
          lanes.spawnT -= dt;
          if (lanes.spawnT <= 0) {
            lanes.spawnT = Math.max(0.62, 1.05 - S.hits * 0.035);
            lanes.obs.push({ lane: Math.floor(rng() * 3), y: -0.08, scored: false });
            if (S.hits >= 4 && rng() < 0.4) { // later: a second hazard, never all 3 lanes
              const other = (lanes.obs[lanes.obs.length - 1].lane + 1 + Math.floor(rng() * 2)) % 3;
              lanes.obs.push({ lane: other, y: -0.08, scored: false });
            }
          }
        }
        const shipY = 0.84;
        for (const ob of lanes.obs) {
          ob.y += lanes.speed * dt;
          if (live && !ob.scored && ob.y > shipY + 0.07) { ob.scored = true; beat(true, 'CLEAR!'); lanes.speed = Math.min(0.62, lanes.speed + 0.018); }
          if (live && !ob.scored && lanes.invuln <= 0 && laneCollides(lanes.ship, shipY, ob)) {
            ob.scored = true; lanes.invuln = 1.1; beat(false, 'HIT TAKEN!');
          }
        }
        lanes.obs = lanes.obs.filter(ob => ob.y < 1.12);
      } else if (mechanic === 'tune') {
        tune.target += Math.sin(S.t * 0.7) * tune.drift * dt + (rng() - 0.5) * 0.02 * dt;
        tune.target = Math.max(0.08, Math.min(0.92, tune.target));
        if (live) {
          if (tuneInBand(tune.value, tune.target, tune.band)) {
            tune.lock += dt / 1.35; tune.lostT = 0;
            if (tune.lock >= 1) {
              tune.lock = 0; tune.band = Math.max(0.04, tune.band - 0.004);
              tune.drift = Math.min(0.11, tune.drift + 0.008);
              tune.target = 0.1 + rng() * 0.8; beat(true, 'LOCKED!');
            }
          } else {
            tune.lock = Math.max(0, tune.lock - dt * 0.5);
            tune.lostT += dt;
            if (tune.lostT > 3.2) { tune.lostT = 0; beat(false, 'SIGNAL LOST!'); }
          }
        }
      }
    }

    function draw() {
      if (!ctx) return;
      const W = canvas.clientWidth || 360, H = canvas.clientHeight || 300;
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1830'); bg.addColorStop(1, '#040a18');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.font = '800 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#8fb4cc'; ctx.fillText(theme.label, W / 2, 20);
      if (mechanic === 'needle') {
        const x0 = W * 0.07, x1 = W * 0.93, y = H * 0.52, h = 34;
        ctx.fillStyle = '#12283f'; ctx.fillRect(x0, y - h / 2, x1 - x0, h);
        const zx0 = x0 + needle.zone.lo * (x1 - x0), zx1 = x0 + needle.zone.hi * (x1 - x0);
        ctx.save(); ctx.shadowColor = '#6cf0bc'; ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(108,240,188,.75)'; ctx.fillRect(zx0, y - h / 2, zx1 - zx0, h); ctx.restore();
        ctx.fillStyle = '#dff7ff'; ctx.font = '800 10px system-ui,sans-serif';
        ctx.fillText(theme.zone, (zx0 + zx1) / 2, y - h / 2 - 10);
        const nx = x0 + needle.pos * (x1 - x0);
        ctx.save(); ctx.shadowColor = theme.a; ctx.shadowBlur = 14;
        ctx.fillStyle = theme.a; ctx.fillRect(nx - 3, y - h * 0.95, 6, h * 1.9); ctx.restore();
        ctx.beginPath(); ctx.moveTo(nx, y - h * 1.25); ctx.lineTo(nx - 9, y - h * 1.6); ctx.lineTo(nx + 9, y - h * 1.6);
        ctx.closePath(); ctx.fillStyle = theme.a; ctx.fill();
        ctx.fillStyle = '#cfe6f5'; ctx.font = '700 12px system-ui,sans-serif';
        ctx.fillText(live ? 'TAP TO FIRE THE SEQUENCE' : 'GET READY…', W / 2, H * 0.82);
      } else if (mechanic === 'lanes') {
        const laneX = i => W * (0.22 + i * 0.28), shipY = H * 0.84;
        ctx.strokeStyle = 'rgba(99,234,255,.25)'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(laneX(i), 30); ctx.lineTo(laneX(i), H - 14); ctx.stroke(); }
        ctx.setLineDash([]);
        for (const ob of lanes.obs) {
          const x = laneX(ob.lane), y = ob.y * H;
          ctx.save(); ctx.translate(x, y); ctx.rotate(S.t * 2 + ob.lane);
          ctx.shadowColor = theme.b; ctx.shadowBlur = 12; ctx.fillStyle = theme.b;
          ctx.beginPath();
          for (let j = 0; j < 7; j++) { const a = j * Math.PI * 2 / 7, r = 17 * (j % 2 ? 0.72 : 1); ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
          ctx.closePath(); ctx.fill(); ctx.restore();
        }
        const sx = laneX(lanes.ship);
        ctx.save(); ctx.translate(sx, shipY);
        if (lanes.invuln > 0) ctx.globalAlpha = 0.45 + 0.3 * Math.sin(S.t * 24);
        ctx.shadowColor = theme.a; ctx.shadowBlur = 16; ctx.fillStyle = theme.a;
        ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(15, 16); ctx.lineTo(0, 7); ctx.lineTo(-15, 16);
        ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#cfe6f5'; ctx.font = '700 12px system-ui,sans-serif';
        ctx.fillText(live ? '◀ TAP SIDES TO STEER ▶' : 'GET READY…', W / 2, H - 8);
      } else {
        const midY = H * 0.46, amp = H * 0.2;
        const wave = (freq, col, width, glow) => {
          ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = width;
          if (glow) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
          ctx.beginPath();
          for (let x = 0; x <= W; x += 4) {
            const y = midY + Math.sin(x / W * Math.PI * 2 * (2 + freq * 9) + S.t * 5) * amp * (0.35 + freq * 0.65);
            x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.stroke(); ctx.restore();
        };
        wave(tune.target, theme.b, 3, true);
        wave(tune.value, theme.a, 2.5, false);
        const inBand = tuneInBand(tune.value, tune.target, tune.band);
        ctx.fillStyle = inBand ? '#6cf0bc' : '#8fb4cc'; ctx.font = '800 11px system-ui,sans-serif';
        ctx.fillText(inBand ? 'IN BAND — HOLD IT' : 'MATCH THE GOLD WAVE', W / 2, 40);
        const bw = W * 0.7, bx = (W - bw) / 2, by = H * 0.8;
        ctx.fillStyle = '#12283f'; ctx.fillRect(bx, by, bw, 12);
        ctx.fillStyle = '#6cf0bc'; ctx.fillRect(bx, by, bw * Math.min(1, tune.lock), 12);
        ctx.fillStyle = '#dff7ff'; ctx.font = '800 10px system-ui,sans-serif';
        ctx.fillText(theme.lock, W / 2, by - 8);
        const dx = W * 0.07 + tune.value * W * 0.86;
        ctx.save(); ctx.shadowColor = theme.a; ctx.shadowBlur = 12; ctx.fillStyle = theme.a;
        ctx.beginPath(); ctx.arc(dx, H * 0.68, 15, 0, 7); ctx.fill(); ctx.restore();
        ctx.strokeStyle = 'rgba(143,180,204,.5)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(W * 0.07, H * 0.68); ctx.lineTo(W * 0.93, H * 0.68); ctx.stroke();
        ctx.fillStyle = '#cfe6f5'; ctx.font = '700 12px system-ui,sans-serif';
        ctx.fillText(live ? 'DRAG THE DIAL' : 'GET READY…', W / 2, H - 10);
      }
      if (S.flash > 0 && S.msg) {
        ctx.globalAlpha = Math.min(1, S.flash / 0.2);
        ctx.fillStyle = S.flashOk ? '#6cf0bc' : '#ff647f';
        ctx.font = '900 26px system-ui,sans-serif';
        ctx.fillText(S.msg, W / 2, H * 0.3); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#8fb4cc'; ctx.font = '800 11px system-ui,sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('SCORE ' + S.hits, 12, 20);
      ctx.textAlign = 'right'; ctx.fillText('ERRORS ' + S.misses, W - 12, 20);
    }

    function frame(now) {
      if (dead) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      step(dt); draw();
      raf = requestAnimationFrame(frame);
    }
    function sizeCanvas() {
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 360, h = canvas.clientHeight || 300;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function pointer(e) {
      if (!canvas) return;
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width);
      if (mechanic === 'needle') {
        if (!live) return;
        if (needleHit(needle.pos, needle.zone)) { beat(true, 'IN THE ZONE!'); needle.speed = Math.min(1.7, needle.speed + 0.07); newZone(); }
        else beat(false, 'OUT OF BAND!');
      } else if (mechanic === 'lanes') {
        lanes.ship = Math.max(0, Math.min(2, lanes.ship + (x < 0.5 ? -1 : 1)));
      } else {
        tune.dragging = true;
        tune.value = Math.max(0, Math.min(1, (x - 0.07) / 0.86));
      }
    }
    function pointerMove(e) {
      if (mechanic !== 'tune' || !tune.dragging || !canvas) return;
      const r = canvas.getBoundingClientRect();
      tune.value = Math.max(0, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width) - 0.07) / 0.86));
    }
    function key(e) {
      if (mechanic === 'lanes') {
        if (e.key === 'ArrowLeft') lanes.ship = Math.max(0, lanes.ship - 1);
        if (e.key === 'ArrowRight') lanes.ship = Math.min(2, lanes.ship + 1);
      } else if (mechanic === 'needle' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault(); pointer({ clientX: 0 });
      } else if (mechanic === 'tune') {
        if (e.key === 'ArrowLeft') tune.value = Math.max(0, tune.value - 0.03);
        if (e.key === 'ArrowRight') tune.value = Math.min(1, tune.value + 0.03);
      }
    }
    const up = () => { tune.dragging = false; };

    return {
      mechanic,
      attach(el) {
        canvas = el; ctx = canvas.getContext('2d'); sizeCanvas();
        canvas.addEventListener('pointerdown', pointer);
        canvas.addEventListener('pointermove', pointerMove);
        addEventListener('pointerup', up);
        addEventListener('keydown', key);
        addEventListener('resize', sizeCanvas);
        last = performance.now(); raf = requestAnimationFrame(frame);
      },
      setLive(v) { live = !!v; },
      destroy() {
        dead = true; cancelAnimationFrame(raf);
        removeEventListener('pointerup', up);
        removeEventListener('keydown', key);
        removeEventListener('resize', sizeCanvas);
      },
      get state() { return { hits: S.hits, misses: S.misses, live }; }
    };
  }

  const api = { MECHANICS, HOWTO, createGame, needleHit, laneCollides, tuneInBand };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFMinigames = api;
})();

/* STARFALL 12.31.0 — Civ VII Phase 3: terrain diorama art (Phase 1 module).
   One home for palette, seeded hash, colour tables and ship path tables so
   TV, phone and the 3D overlay stop drifting apart (visual plan §5/§8).
   tv.js adopts it first; play.js parity lands in Phase 5. Everything is
   procedural, seeded by hash(q,r) so art is stable frame-to-frame and
   identical on every surface. No assets, no downloads. */
(() => {
  'use strict';

  /* Seeded hash: same (a,b) -> same [0,1) on every device, every frame. */
  const hash = (a, b) => {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const PALETTE = {
    voidDeep: '#02050d', voidMid: '#050c1b', voidLift: '#0b1d36',
    instrument: '#63eaff', warning: '#ffd166', danger: '#ff647f',
    good: '#6cf0bc', text: '#e9f7ff', muted: '#91b6ca'
  };

  /* Faction colours + glyphs (ownership language, reserved for entities). */
  const FC = { terran: '#63eaff', refugees: '#ffd166', choir: '#d36bff', syndicate: '#ff9a3d', helix: '#6cf0bc', leviathan: '#ff3b5c' };
  const GLYPH = { choir: '◈', syndicate: '⬟', helix: '⬢', leviathan: '✹' };

  /* Player colours: standard set + Okabe–Ito colour-blind-safe set. */
  const PCOL_STD = ['#00B7E8', '#E69F00', '#009E73', '#CC79A7', '#0072B2', '#D55E00'];
  const PCOL_CB = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#CC79A7'];
  /* 3D-overlay player ring colours (brighter, read over dimmed stage). */
  const PCOL_3D = ['#63eaff', '#ffd166', '#8ef0a0', '#ff8fb1', '#b28bff', '#ffa95c'];

  /* Planet kinds: [lit, dark] pair for the 2D diorama disc… */
  const KCOL = {
    rocky: ['#e0b184', '#7a4f33'], ocean: ['#78c2ff', '#1a4f8f'],
    ice: ['#e8fbff', '#6aa6c9'], gas: ['#ffd29a', '#a5622a'],
    ruins: ['#d9b8ff', '#4a2c7a'], forge: ['#ffb070', '#8f2410'],
    beacon: ['#ff8a9b', '#5b1020']
  };
  /* …and the flat sphere colour the 3D overlay uses for the same kind. */
  const PLANET_3D = { rocky: '#bd895d', ocean: '#318dc3', ice: '#b8e9f5', gas: '#c68a4e', ruins: '#9c78bd', forge: '#c65d32', beacon: '#ce687e' };

  /* Terrain: 2D hex fill (translucent, over backdrop) + 3D prism colour. */
  const TILE_FILL = {
    void: 'rgba(22,58,96,.62)', nebula: 'rgba(86,52,140,.5)',
    asteroid: 'rgba(38,48,66,.7)', hole: 'rgba(0,0,6,.92)',
    system: 'rgba(20,50,82,.62)', beacon: 'rgba(60,14,28,.7)',
    unseen: 'rgba(3,7,16,.78)'
  };
  const TILE_3D = { void: '#18344d', nebula: '#67468f', asteroid: '#566574', hole: '#241b46', system: '#315e82', beacon: '#8a3448' };

  /* District/building colours (city sprawl, Phase 4 builds on these). */
  const BUILDING = {
    lab: '#9b7cff', foundry: '#f08a38', farm: '#56c98b', shipyard: '#55bfe8',
    defense: '#ee667d', barracks: '#c4a36b', academy: '#d9b56d', market: '#64c8ad',
    refinery: '#df8c4d', biosphere: '#70d89c', housing: '#76b8e8',
    powerStation: '#f0cf67', orbitalWorks: '#8cb7d8', precursor_archive: '#b58cff'
  };

  /* Ship silhouette path tables (unit-space polygons, nose +x). Phase 5
     replaces these with the silhouette-first set; the table lives here so
     TV and phone share one definition from now on. */
  const SHIPS = {
    Vanguard: [[1, 0], [-.7, .75], [-.35, 0], [-.7, -.75]],
    Scout: [[1.2, 0], [-.6, .38], [-.3, 0], [-.6, -.38]],
    Medic: [[.8, 0], [.2, .55], [-.7, .55], [-.5, 0], [-.7, -.55], [.2, -.55]],
    Technician: [[1, 0], [0, .6], [-.8, .25], [-.8, -.25], [0, -.6]],
    Psion: [[1, 0], [0, .7], [-.8, 0], [0, -.7]],
    Infiltrator: [[1.1, 0], [-.2, .35], [-.8, .6], [-.5, 0], [-.8, -.6], [-.2, -.35]],
    gunboat: [[1.15, 0], [.1, .35], [-.25, .2], [-.7, .55], [-.55, 0], [-.7, -.55], [-.25, -.2], [.1, -.35]],
    frigate: [[1.1, 0], [.3, .5], [-.25, .25], [-.7, .45], [-.55, 0], [-.7, -.45], [-.25, -.25], [.3, -.5]],
    destroyer: [[1.25, 0], [.4, .45], [.05, .15], [-.65, .5], [-.9, 0], [-.65, -.5], [.05, -.15], [.4, -.45]],
    cruiser: [[.95, 0], [.45, .6], [-.1, .38], [-.65, .6], [-.9, 0], [-.65, -.6], [-.1, -.38], [.45, -.6]]
  };

  /* Quality budgets (visual plan §4 hard ceilings). Index = qLevel
     0 LOW / 1 MEDIUM / 2 HIGH. One table every renderer reads. */
  const QUALITY = [
    { name: 'LOW', glow: 0, parts: .25, cap: 140, fancy: false, statViewThrottle: 1.0, dprBudget: 1.4e6, labelCap: 18, nebulaPuffs: 2, ridgeRocks: 5, driftPx: 0, breathe: 0, moons: 1, layeredBake: false },
    { name: 'MEDIUM', glow: .5, parts: .6, cap: 320, fancy: true, statViewThrottle: .8, dprBudget: 4.2e6, labelCap: 34, nebulaPuffs: 3, ridgeRocks: 7, driftPx: 3, breathe: .15, moons: 2, layeredBake: true },
    { name: 'HIGH', glow: 1, parts: 1, cap: 700, fancy: true, statViewThrottle: .35, dprBudget: 8.3e6, labelCap: 56, nebulaPuffs: 3, ridgeRocks: 9, driftPx: 4, breathe: .15, moons: 2, layeredBake: true }
  ];

  /* '#rgb'/'#rrggbb' + 2-hex alpha suffix; non-hex colours pass through. */
  const withHexAlpha = (color, alpha) => {
    const value = String(color || '#ffffff').trim();
    const shortHex = /^#([0-9a-f]{3})$/i.exec(value);
    if (shortHex) return '#' + shortHex[1].split('').map(ch => ch + ch).join('') + alpha;
    if (/^#[0-9a-f]{6}$/i.test(value)) return value + alpha;
    return value;
  };

  /* '#rrggbb' -> [r,g,b] in 0..1 (WebGL vertex colours). */
  const rgb = value => {
    const s = String(value || '#70cfff').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(x => x + x).join('') : s.slice(0, 6), 16);
    return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [.35, .75, 1];
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shade = (c, k) => '#' + rgb(c).map(v => Math.round(clamp(v * k, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

  /* Pointy-top hex path on any 2D context. */
  function hexPath(g, x, y, s) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i - 30);
      g[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a), y + s * Math.sin(a));
    }
    g.closePath();
  }


  /* ── 12.31.0 Phase 3 terrain diorama (plan §6 LOD / §8 art) ──────────
     Pure seeded helpers: tv.js bakes with them, tests assert them, phone
     parity (Phase 8) reuses them. No per-frame allocation in tv.js beyond
     these small bake-time arrays; breathing/drift are layer alpha/offset. */

  /* Hex chart lines: faint at universe/galaxy altitude, gone at action
     altitude where terrain must feel continuous (eff = size*cam.z px). */
  const hexLineAlpha = effPx => {
    const e = Number(effPx);
    if (!Number.isFinite(e) || e <= 8) return .26;
    if (e >= 30) return 0;
    if (e <= 18) return .26 - (e - 8) / 10 * .12;      // .26 -> .14
    return .14 * (1 - (e - 18) / 12);                    // .14 -> 0
  };

  /* Galaxy hue -> backdrop/nebula tint. Galaxy tint lives in terrain and
     backdrop only; player colours stay reserved for ownership (§8). */
  function galaxyTint(hue) {
    const h = ((Number(hue) || 190) % 360 + 360) % 360;
    const c = .72, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = .5 - c / 2;
    const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
    const vec = seg.map(v => clamp(v + m, 0, 1));
    return { hue: h, vec, css: `hsl(${h},85%,62%)`,
      rgba: a => `hsla(${h},85%,62%,${a})`,
      rgba2: a => `hsla(${(h + 55) % 360},85%,68%,${a})` };
  }

  /* Nebula = weather: seeded puffs centred on the hex but radius > hex, so
     clusters bleed across edges and read as terrain, not tiles. Offsets in
     hex-size units; alpha falls off in the radial gradient tv.js bakes. */
  function nebulaPuffs(q, r, hue, count) {
    const n = Math.max(1, Math.min(3, count || 3)), tint = galaxyTint(hue == null ? 285 : hue);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = hash(q + i * 3, r * 7 - i) * 6.283, d = .42 * hash(r - i, q + i * 5);
      out.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d * .72,
        rad: .88 + hash(q - i, r + i * 11) * .38,           // > inradius: bleeds
        color: i % 2 ? tint.rgba2(.30) : tint.rgba(.34) });
    }
    return out;
  }

  /* Asteroid belt = rocky ridge: rocks along a seeded spine through the hex
     (spineAngle from belt neighbours when tv.js knows them), shaded with a
     rim-light side. Positions in hex-size units along/across the spine. */
  function ridgeRocks(q, r, spineAngle, count) {
    const n = Math.max(3, Math.min(9, count || 7));
    const ang = Number.isFinite(spineAngle) ? spineAngle : hash(q, r * 3) * Math.PI;
    const out = [];
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : -0.88 + 1.76 * i / (n - 1);   // along spine
      out.push({ u: u + (hash(q + i, r) - .5) * .14,
        v: (hash(r + i, q * 5) - .5) * .34,                  // across spine
        rad: .07 + hash(i + 3, q + r) * .085,
        shade: 118 + Math.floor(hash(i, q) * 82), seed: hash(q * 3 + i, r + i) });
    }
    return { angle: ang, rocks: out };
  }

  /* Star system depth: richer systems literally look bigger; 1-2 elliptical
     orbits (moons/planets) + a parallax factor vs the terrain bake. */
  function systemDepth(q, r, rich, kind) {
    const rr = clamp(Number(rich) || 2, 0, 5);
    const planetScale = .82 + rr * .11;                       // .82 .. 1.37
    const tilt = -.42 + hash(q, r) * .3;
    const orbits = [{ rx: .52, ry: .22, tilt, speed: .5 + hash(q, r) * .5,
      phase: hash(r, q) * 6.283, moonR: .045 }];
    if (rr >= 3 || kind === 'gas') orbits.push({ rx: .74, ry: .31, tilt,
      speed: .28 + hash(r * 3, q) * .3, phase: hash(q * 7, r) * 6.283, moonR: .034 });
    return { planetScale, orbits, parallax: .012 };
  }

  /* Territory breathing: ~4 s period, ±15% alpha, quality-gated amplitude,
     contested edges pulse faster. Reduced motion / LOW = steady 1. */
  function borderBreath(t, opts) {
    const o = opts || {}, amp = o.reduced ? 0 : clamp(Number(o.amplitude) || 0, 0, .2);
    if (!amp) return 1;
    const period = o.contested ? 1.6 : 4;
    return clamp(1 - amp * (.5 - .5 * Math.sin((Number(t) || 0) * 6.283 / period)), 0, 1); // alpha in [1-amp, 1]
  }

  /* Nebula drift: baked-layer offset oscillation only (±2-4 px, ~30 s).
     Reduced motion / LOW (driftPx 0) = no offset. */
  function driftOffset(t, opts) {
    const o = opts || {}, px = o.reduced ? 0 : clamp(Number(o.driftPx) || 0, 0, 4);
    if (!px) return { x: 0, y: 0 };
    const w = (Number(t) || 0) * 6.283 / 30;
    return { x: Math.sin(w) * px, y: Math.cos(w * .83) * px * .62 };
  }

  /* Fog edge softening: unseen hexes beside seen space feather in instead
     of a hard board edge. edge = seen-neighbour fraction 0..1. */
  const fogAlpha = edge => .4 - clamp(Number(edge) || 0, 0, 1) * .16; // deep fog stays the legacy .4

  /* Deep void: sparse cold stars, no hex strokes (§8). Deterministic. */
  function voidStar(q, r) {
    const h = hash(q * 13, r * 17);
    if (h <= .9) return null;
    return { dx: (hash(q, r * 3) - .5) * 1.1, dy: (hash(r, q * 3) - .5) * 1.1,
      rad: .012 + hash(q + r, q - r) * .02, alpha: .3 + h * .45 };
  }

  /* Black hole / hazard shape language: danger reads by shape, not colour
     alone — accretion disc + lensing ring; hazards get a storm band. */
  function blackHoleArt(q, r) {
    return { tilt: -.5 + hash(q, r) * .24, coreR: .32, lensR: .58,
      rings: [.5, .66, .84].map((rad, i) => ({ rad, width: .075 - i * .018,
        alpha: .8 - i * .2, arc: 4.2 - i * .5, phase: hash(q + i, r) * 6.283 })) };
  }
  const HAZARD = {
    ion: { color: '#73eaff', symbol: 'ϟ' }, debris: { color: '#ffc66d', symbol: '!' },
    radiation: { color: '#9df27b', symbol: '☢' }, shear: { color: '#ce9bff', symbol: '↯' }
  };
  const hazardArt = kind => HAZARD[kind] || { color: '#ff9b73', symbol: '!' };

  /* Territory wash: ~22% fill, capital core brighter (§8 two-pass border). */
  const territoryWash = capital => capital ? '3d' : '38'; // hex alpha suffix

  const api = {
    hash, PALETTE, FC, GLYPH, PCOL_STD, PCOL_CB, PCOL_3D,
    KCOL, PLANET_3D, TILE_FILL, TILE_3D, BUILDING, SHIPS, QUALITY,
    withHexAlpha, rgb, shade, clamp, hexPath,
    hexLineAlpha, galaxyTint, nebulaPuffs, ridgeRocks, systemDepth,
    borderBreath, driftOffset, fogAlpha, voidStar, blackHoleArt,
    hazardArt, territoryWash
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFArt = api;
})();

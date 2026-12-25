/* STARFALL 12.29.0 — Civ VII Phase 1: shared art module.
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
    { name: 'LOW', glow: 0, parts: .25, cap: 140, fancy: false, statViewThrottle: 1.0, dprBudget: 1.4e6, labelCap: 18 },
    { name: 'MEDIUM', glow: .5, parts: .6, cap: 320, fancy: true, statViewThrottle: .8, dprBudget: 4.2e6, labelCap: 34 },
    { name: 'HIGH', glow: 1, parts: 1, cap: 700, fancy: true, statViewThrottle: .35, dprBudget: 8.3e6, labelCap: 56 }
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

  const api = {
    hash, PALETTE, FC, GLYPH, PCOL_STD, PCOL_CB, PCOL_3D,
    KCOL, PLANET_3D, TILE_FILL, TILE_3D, BUILDING, SHIPS, QUALITY,
    withHexAlpha, rgb, shade, clamp, hexPath
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFArt = api;
})();

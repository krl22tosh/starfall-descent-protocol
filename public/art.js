/* STARFALL 12.35.0 — Civ VII Phase 7: The New World (Phase 1 module;
 * Phase 6 HUD/minimap + Phase 7 crossing arcs/new silhouettes).
   One home for palette, seeded hash, colour tables and ship path tables so
   TV, phone and the 3D overlay stop drifting apart (visual plan §5/§8).
   tv.js and play.js both draw cities (Phase 4) and units (Phase 5) from it. Everything is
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
  const FC = { terran: '#63eaff', refugees: '#ffd166', choir: '#d36bff', syndicate: '#ff9a3d', helix: '#6cf0bc', leviathan: '#ff3b5c',
    /* 12.35.0 Phase 7 New World powers */
    mycelial: '#5ee8a0', spore: '#9be15d', forge: '#ffb35c', claimjumpers: '#ff8a5c' };
  const GLYPH = { choir: '◈', syndicate: '⬟', helix: '⬢', leviathan: '✹', mycelial: '♧', spore: '✿', forge: '⚒', claimjumpers: '⚓' };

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
    lab: '#9b7cff', dataCenter: '#8a6cff', foundry: '#f08a38', farm: '#56c98b', shipyard: '#55bfe8',
    defense: '#ee667d', barracks: '#c4a36b', academy: '#d9b56d', market: '#64c8ad',
    refinery: '#df8c4d', biosphere: '#70d89c', housing: '#76b8e8',
    powerStation: '#f0cf67', orbitalWorks: '#8cb7d8', precursor_archive: '#b58cff',
    bastion: '#d98a7a', battery: '#ff8a6b', sensorArray: '#7ae0ff',
    tradeHub: '#ffd166', shieldDome: '#8fd8ff', shieldGenerator: '#8fd8ff',
    embassy: '#e8d9a8', consulate: '#d8c898', diplomaticQuarter: '#f0e0b0',
    commsHub: '#7affd8', intelligence: '#b58cff', heavyTurret: '#ff7a5c',
    flakBattery: '#ffb36b', antiCapital: '#ff5c7a', antiCloak: '#7ae0ff',
    bunker: '#b8a888', commandFortress: '#e8b36b', researchOutpost: '#9b7cff',
    agricultureDome: '#70d89c', extractor: '#ffd166', sensorOutpost: '#7ae0ff',
    commsRelay: '#7affd8', forge: '#ffb36b', observatory: '#b58cff',
    citadel: '#ff8a9b', concord: '#ffd166', warpgate: '#63eaff'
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
    { name: 'LOW', glow: 0, parts: .25, cap: 140, fancy: false, statViewThrottle: 1.0, dprBudget: 1.4e6, labelCap: 18, nebulaPuffs: 2, ridgeRocks: 5, driftPx: 0, breathe: 0, moons: 1, layeredBake: false, cityLights: 6, cityTraffic: 0, atlasCell: 96, unitGlow: 0 },
    { name: 'MEDIUM', glow: .5, parts: .6, cap: 320, fancy: true, statViewThrottle: .8, dprBudget: 4.2e6, labelCap: 34, nebulaPuffs: 3, ridgeRocks: 7, driftPx: 3, breathe: .15, moons: 2, layeredBake: true, cityLights: 14, cityTraffic: 3, atlasCell: 128, unitGlow: 1 },
    { name: 'HIGH', glow: 1, parts: 1, cap: 700, fancy: true, statViewThrottle: .35, dprBudget: 8.3e6, labelCap: 56, nebulaPuffs: 3, ridgeRocks: 9, driftPx: 4, breathe: .15, moons: 2, layeredBake: true, cityLights: 26, cityTraffic: 6, atlasCell: 160, unitGlow: 1 }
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


  /* ── 12.32.0 Phase 4 cities sprawl (plan §8) ─────────────────────────
     Tier 1-6 rendering from real buildingSites/districts. Static district
     silhouettes + sprawl filler + light fields are baked (TV buildStatic,
     phone map pass); only twinkling lights / traffic specks are live and
     quality-gated. Same draw functions on TV and phone = planner parity. */

  /* District silhouette families: role readable by shape alone (§8).
     spire=science, stacks=industry, dome=food/habitat, gantry=trade/yard,
     turret=defense, ring=orbital, archive=precursor/diplomacy, civic=admin. */
  const DISTRICT_KIND = {
    lab: 'spire', dataCenter: 'spire', academy: 'spire', sensorArray: 'spire',
    sensorOutpost: 'spire', researchOutpost: 'spire', intelligence: 'spire',
    antiCloak: 'spire', observatory: 'spire',
    foundry: 'stacks', refinery: 'stacks', orbitalWorks: 'stacks',
    powerStation: 'stacks', forge: 'stacks',
    farm: 'dome', biosphere: 'dome', housing: 'dome', agricultureDome: 'dome',
    shieldDome: 'shield', shieldGenerator: 'shield',
    shipyard: 'gantry', market: 'gantry', tradeHub: 'gantry',
    defense: 'turret', battery: 'turret', heavyTurret: 'turret',
    flakBattery: 'turret', antiCapital: 'turret', bastion: 'turret',
    bunker: 'turret', commandFortress: 'turret', barracks: 'turret',
    citadel: 'turret',
    precursor_archive: 'archive', embassy: 'civic', consulate: 'civic',
    diplomaticQuarter: 'civic', commsHub: 'ring', commsRelay: 'ring',
    extractor: 'extractor', concord: 'ring', warpgate: 'ring'
  };
  const DISTRICT_GLYPH = {
    lab: '✧', foundry: '⚙', farm: '♧', shipyard: '⌑', barracks: '⚔',
    defense: '▦', sensorArray: '◉', housing: '▥', market: '₡',
    refinery: '⛏', dataCenter: '⌘', academy: '♜', biosphere: '♧',
    tradeHub: '⇄', orbitalWorks: '⚒', embassy: '⚖', intelligence: '◈',
    shieldDome: '⬡', shieldGenerator: '⬡', bunker: '▦',
    commandFortress: '♜', precursor_archive: '⌘', battery: '▦', heavyTurret: '⬢',
    flakBattery: '✥', antiCapital: '◎', antiCloak: '◉', bastion: '▤'
  };
  function districtArt(id) {
    const kind = DISTRICT_KIND[id] || 'civic';
    return { id: id || 'civic', kind, color: BUILDING[id] || '#8fc8d9',
      glyph: DISTRICT_GLYPH[id] || '◆',
      /* 12.36.0 Karl: shapes, not just colours. Height AND footprint
         spread widened so families read by outline alone from the
         couch: needle spire, squat wide dome, broad gantry frame,
         low turret bunker, twin civic towers. Colour is secondary. */
      height: { spire: 1.5, stacks: 1.05, dome: .58, gantry: .88, turret: .78,
        ring: .55, archive: 1.0, civic: 1.18, shield: .6, extractor: .88 }[kind],
      width: { spire: .68, stacks: 1.18, dome: 1.3, gantry: 1.34, turret: 1.12,
        ring: 1.24, archive: 1.18, civic: .94, shield: 1.36, extractor: .84 }[kind] };
  }

  const TIER_NAMES = ['', 'Orbital Space Station', 'Planetary Colony',
    'Planetary City', 'Metropolis', 'Megalopolis', 'Planetopia'];
  /* Sprawl extent = f(tier, pop, buildings), deterministic seeded.
     lightRadius/sprawlRadius in hex units; rings = orbital ring segments. */
  function cityTierArt(tier, pop, buildingCount, territoryRadius) {
    const t = clamp(Math.round(Number(tier) || 1), 1, 6);
    const pp = Math.max(1, Number(pop) || 1), bc = Math.max(0, Number(buildingCount) || 0);
    const terr = clamp(Number(territoryRadius) || 1, 1, 3);
    const sprawlCells = t === 1 ? 0 : [0, 0, 2, 5, 9, 14, 20][t] + Math.min(3, Math.floor(bc / 3));
    const lightRadius = Math.min(terr + .35, [.55, .95, 1.35, 1.95, 2.6, 3.3][t - 1] + Math.min(.25, pp * .012));
    const rings = t === 1 ? [{ rx: .72, ry: .3, arc: 6.29 }]
      : t === 2 ? []
      : t === 3 ? [{ rx: .95, ry: .38, arc: 3.6 }]
      : t === 4 ? [{ rx: 1.05, ry: .42, arc: 6.29 }]
      : t === 5 ? [{ rx: 1.1, ry: .44, arc: 6.29 }, { rx: 1.38, ry: .55, arc: 4.4 }]
      : [{ rx: 1.15, ry: .46, arc: 6.29 }, { rx: 1.5, ry: .6, arc: 6.29 }, { rx: 1.82, ry: .72, arc: 4.8 }];
    return { tier: t, name: TIER_NAMES[t], sprawlCells,
      sprawlRadius: Math.min(terr, [0, 0, 1, 1, 2, 3, 3][t]),
      lightRadius, rings,
      skyline: Math.min([4, 7, 10, 13, 16, 18][t - 1], 2 + t + Math.floor(pp / 3) + bc),
      domeScale: [.34, .46, .52, .58, .64, .72][t - 1],
      lightCount: [5, 10, 18, 30, 46, 68][t - 1] + Math.min(12, pp),
      beacon: t >= 5, jewel: t >= 6, station: t === 1,
      pips: '●'.repeat(t) + '○'.repeat(6 - t) };
  }

  const hexDist = (aq, ar, bq, br) =>
    Math.max(Math.abs(aq - bq), Math.abs(ar - br), Math.abs(aq + ar - bq - br));

  /* Real district sites first (exact hexes), then seeded sprawl filler
     (habitat/light spill, alpha falls with distance) spreading to
     neighbouring hexes as tier rises. Filler never claims a district. */
  function sprawlCells(colony) {
    const c = colony || {}, q = Number(c.q) || 0, r = Number(c.r) || 0;
    const art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const sites = (c.buildingSites || []).filter(x => x && x.q != null)
      .map(x => ({ q: x.q, r: x.r, id: x.id, level: x.level || 1, real: true, dist: hexDist(q, r, x.q, x.r) }));
    const taken = new Set([q + ',' + r, ...sites.map(x => x.q + ',' + x.r)]);
    const cand = [];
    const R = art.sprawlRadius;
    for (let dq = -R; dq <= R; dq++) for (let dr = -R; dr <= R; dr++) {
      const d = hexDist(0, 0, dq, dr);
      if (!d || d > R || taken.has((q + dq) + ',' + (r + dr))) continue;
      cand.push({ q: q + dq, r: r + dr, dist: d, seed: hash(q + dq * 7, r + dr * 13) });
    }
    cand.sort((a, b) => a.dist - b.dist || a.seed - b.seed);
    const fillerKinds = ['housing', 'market', 'powerStation', 'housing', 'biosphere'];
    const filler = cand.slice(0, art.sprawlCells).map((x, i) => ({
      q: x.q, r: x.r, dist: x.dist, real: false, level: 1,
      id: fillerKinds[Math.floor(x.seed * fillerKinds.length) % fillerKinds.length],
      alpha: Math.max(.22, .62 - x.dist * .14), seed: x.seed, i }));
    return { art, sites, filler, cells: sites.concat(filler) };
  }

  /* Seeded city light field: denser/brighter toward the core. dx/dy in
     hex-size units. Baked subset = static field; live subset twinkles. */
  function cityLights(colony, count) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const n = Math.max(0, Math.min(count == null ? art.lightCount : count, 90));
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = hash((c.q || 0) + i * 3, (c.r || 0) - i) * 6.283;
      const d = Math.pow(hash(i + 11, (c.q || 0) + (c.r || 0)), .62) * art.lightRadius;
      out.push({ dx: Math.cos(a) * d * .92, dy: Math.sin(a) * d * .72,
        rad: .018 + hash(i, 7) * .03, phase: hash(i * 5, 3) * 6.283,
        warm: hash(i, 19) > .38, alpha: .35 + .6 * (1 - d / Math.max(.01, art.lightRadius)) });
    }
    return out;
  }

  /* Traffic specks on orbital/sprawl lanes. Reduced motion = parked. */
  function trafficSpecks(colony, count, t, reduced) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const n = Math.max(0, Math.min(count || 0, 8)), out = [], tt = reduced ? 0 : (Number(t) || 0);
    for (let i = 0; i < n; i++) {
      const lane = art.rings.length ? art.rings[i % art.rings.length] : { rx: .8, ry: .34 };
      const a = hash((c.q || 0) + i, (c.r || 0)) * 6.283 + tt * (.25 + hash(i, 4) * .3) * (i % 2 ? -1 : 1);
      out.push({ dx: Math.cos(a) * lane.rx, dy: Math.sin(a) * lane.ry - .08,
        rad: .022 + hash(i, 9) * .018, warm: i % 3 !== 0 });
    }
    return out;
  }

  /* City banner: name + tier pips + production (queue % wins, else net
     output). One string TV label manager and phone banner both render. */
  function cityBanner(colony) {
    const c = colony || {}, art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    let prod = '';
    const q0 = (c.queue || [])[0];
    if (q0) prod = '⚙' + Math.round(clamp((q0.progress || 0) / Math.max(1, q0.required || 1), 0, 1) * 100) + '%';
    else {
      const sum = Object.entries(c.production || {})
        .filter(([k, v]) => k !== 'deposits' && Number(v) > 0)
        .reduce((n, [, v]) => n + Number(v), 0);
      if (sum) prod = '⬢+' + Math.round(sum);
    }
    const name = String(c.name || 'COLONY').toUpperCase();
    return { name, pips: art.pips, prod, tier: art.tier,
      text: name + ' ' + art.pips + (prod ? ' ' + prod : '') };
  }

  /* District silhouette on any 2D context. s = hex size px. opts:
     {level, alpha, ghost (planner preview), seedQ, seedR, glow} */
  function drawDistrict(g, x, y, s, id, opts) {
    const o = opts || {}, d = districtArt(id), col = d.color;
    const u = s * .46 * (1 + Math.min(4, Math.max(0, (o.level || 1) - 1)) * .07);
    g.save(); g.translate(x, y); g.scale(d.width || 1, 1);
    g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.ghost) { hexPath(g, 0, 0, s * .92); g.fillStyle = col + '2e'; g.fill();
      g.strokeStyle = col; g.lineWidth = Math.max(1.5, s * .05); g.setLineDash([s * .16, s * .11]); g.stroke(); g.setLineDash([]); }
    g.fillStyle = 'rgba(2,6,14,.55)'; g.beginPath(); g.ellipse(u * .12, u * .52, u * .95, u * .26, 0, 0, 7); g.fill();
    g.strokeStyle = col; g.fillStyle = shade(col, .55); g.lineWidth = Math.max(1.4, s * .05);
    if (o.glow) { g.shadowColor = col; g.shadowBlur = s * .16; }
    const base = u * .5, h = u * d.height;
    if (d.kind === 'spire') {
      g.beginPath(); g.moveTo(-u * .3, base); g.lineTo(-u * .1, base - h); g.lineTo(u * .1, base - h); g.lineTo(u * .3, base); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, base - h); g.lineTo(0, base - h - u * .34); g.stroke();
      g.fillStyle = '#eafaff'; g.beginPath(); g.arc(0, base - h - u * .4, Math.max(1.2, u * .09), 0, 7); g.fill();
    } else if (d.kind === 'stacks') {
      [-.52, -.05, .42].forEach((fx, i) => { const sh = h * (.72 + i * .16);
        g.fillRect(u * fx - u * .14, base - sh, u * .28, sh); g.strokeRect(u * fx - u * .14, base - sh, u * .28, sh);
        g.fillStyle = col; g.fillRect(u * fx - u * .14, base - sh, u * .28, u * .1); g.fillStyle = shade(col, .55); });
      g.fillStyle = 'rgba(220,240,255,.35)';
      [-.52, .42].forEach(fx => { g.beginPath(); g.arc(u * fx + u * .12, base - h - u * .18, u * .16, 0, 7); g.fill(); });
    } else if (d.kind === 'dome' || d.kind === 'shield') {
      g.beginPath(); g.arc(0, base, u * .72, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-u * .72, base); g.lineTo(u * .72, base); g.stroke();
      for (const fx of [-.38, 0, .38]) { g.beginPath(); g.ellipse(0, base, u * .72 * Math.abs(fx || .06) + u * .05, u * .72, 0, Math.PI, 0); g.stroke(); }
      if (d.kind === 'shield') { g.setLineDash([u * .14, u * .1]); g.beginPath(); g.arc(0, base, u * .92, Math.PI * 1.05, -Math.PI * .05); g.stroke(); g.setLineDash([]); }
    } else if (d.kind === 'gantry') {
      g.strokeRect(-u * .68, base - h, u * 1.36, h);
      g.beginPath(); g.moveTo(-u * .68, base - h); g.lineTo(u * .68, base); g.moveTo(u * .68, base - h); g.lineTo(-u * .68, base); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(-u * .42, base - h * .42); g.lineTo(u * .5, base - h * .55); g.lineTo(u * .34, base - h * .3); g.lineTo(-u * .3, base - h * .22); g.closePath(); g.fill();
    } else if (d.kind === 'turret') {
      /* 12.38.0 each turret type reads by silhouette alone: flak twin
         sky barrels, anti-capital one long barrel, bunker/bastion low
         wall with no barrel, fortress tall keep, grid dome + stub. */
      const id = d.id;
      const wallH = (id === 'bunker' || id === 'bastion') ? .42 : id === 'commandFortress' ? .85 : .62;
      g.beginPath(); g.moveTo(-u * .62, base); g.lineTo(-u * .4, base - h * wallH); g.lineTo(u * .4, base - h * wallH); g.lineTo(u * .62, base); g.closePath(); g.fill(); g.stroke();
      if (id === 'bunker' || id === 'bastion' || id === 'barracks') {
        g.fillStyle = col; g.fillRect(-u * .34, base - h * wallH - u * .07, u * .68, u * .07);
      } else if (id === 'defense' || id === 'citadel') {
        g.beginPath(); g.arc(0, base - h * wallH, u * .3, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
        g.lineWidth = Math.max(1.6, s * .07); g.beginPath(); g.moveTo(u * .08, base - h * wallH - u * .18); g.lineTo(u * .52, base - h * wallH - u * .42); g.stroke();
      } else {
        g.fillRect(-u * .2, base - h * .95, u * .4, h * .36); g.strokeRect(-u * .2, base - h * .95, u * .4, h * .36);
        g.lineWidth = Math.max(1.6, s * .07); g.beginPath();
        if (id === 'flakBattery') { g.moveTo(-u * .08, base - h * .9); g.lineTo(-u * .34, base - h * 1.34); g.moveTo(u * .08, base - h * .9); g.lineTo(u * .34, base - h * 1.34); }
        else if (id === 'antiCapital') { g.moveTo(u * .05, base - h * .86); g.lineTo(u * 1.05, base - h * 1.02); }
        else if (id === 'battery' || id === 'heavyTurret') { g.moveTo(u * .02, base - h * .88); g.lineTo(u * .66, base - h * 1.14); g.moveTo(u * .14, base - h * .78); g.lineTo(u * .78, base - h * 1.0); }
        else { g.moveTo(u * .1, base - h * .82); g.lineTo(u * .78, base - h * 1.12); }
        g.stroke();
      }
    } else if (d.kind === 'ring') {
      g.beginPath(); g.ellipse(0, base - h * .55, u * .8, u * .3, -.22, 0, 7); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(0, base - h * .55, u * .2, 0, 7); g.fill();
      g.beginPath(); g.moveTo(0, base - h * .35); g.lineTo(0, base); g.stroke();
    } else if (d.kind === 'archive') {
      for (let i = 0; i < 3; i++) { const w = u * (1.3 - i * .36), yy = base - i * h * .3;
        g.fillRect(-w / 2, yy - h * .3, w, h * .3); g.strokeRect(-w / 2, yy - h * .3, w, h * .3); }
      g.fillStyle = '#eafaff'; g.beginPath(); g.arc(0, base - h - u * .12, Math.max(1.2, u * .11), 0, 7); g.fill();
    } else if (d.kind === 'extractor') {
      g.beginPath(); g.moveTo(-u * .55, base); g.lineTo(0, base - h); g.lineTo(u * .55, base); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, base - h); g.lineTo(0, base + u * .08); g.stroke();
      g.fillStyle = col; g.fillRect(-u * .3, base - h * .34, u * .6, u * .12);
    } else { /* civic twin towers + banner fin */
      g.fillRect(-u * .58, base - h * .78, u * .42, h * .78); g.strokeRect(-u * .58, base - h * .78, u * .42, h * .78);
      g.fillRect(u * .16, base - h, u * .42, h); g.strokeRect(u * .16, base - h, u * .42, h);
      g.fillStyle = col; g.beginPath(); g.moveTo(u * .37, base - h); g.lineTo(u * .78, base - h + u * .14); g.lineTo(u * .37, base - h + u * .28); g.closePath(); g.fill();
    }
    g.shadowBlur = 0;
    /* lit windows, seeded so bake and phone agree */
    g.fillStyle = 'rgba(234,250,255,.9)';
    const sq = o.seedQ || 0, sr = o.seedR || 0;
    for (let i = 0; i < 5; i++) {
      if (hash(sq + i, sr - i) < .3) continue;
      g.fillRect((hash(i, sq) - .5) * u * .9, base - h * (.18 + hash(sr, i) * .62),
        Math.max(1, s * .045), Math.max(1, s * .055));
    }
    g.restore();
    return d;
  }

  /* City core by tier. s = hex size px. opts {color, capital, time,
     reduced, fancy, alpha, effPx}. Orbital rings + dome/skyline/beacon. */
  function drawCityCore(g, x, y, s, colony, opts) {
    const o = opts || {}, c = colony || {}, col = o.color || '#63eaff';
    const art = cityTierArt(c.tier, c.pop, (c.buildings || []).length, c.territoryRadius);
    const tt = o.reduced ? 0 : (Number(o.time) || 0);
    g.save(); g.translate(x, y); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    /* light-field halo: high tiers read as a glowing node at galaxy zoom */
    const haloR = s * Math.max(.8, art.lightRadius * .72);
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, haloR);
    halo.addColorStop(0, withHexAlpha(col, art.jewel ? '66' : art.tier >= 4 ? '4d' : '30'));
    halo.addColorStop(1, withHexAlpha(col, '00'));
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, haloR, 0, 7); g.fill();
    /* orbital rings (behind core), slow rotation unless reduced motion */
    art.rings.forEach((ring, i) => {
      g.save(); g.rotate(-.22 + (o.fancy ? tt * .05 * (i % 2 ? -1 : 1) : 0));
      g.strokeStyle = art.jewel ? '#ffd166' : col; g.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (.55 + i * .12);
      g.lineWidth = Math.max(1, s * .045);
      g.beginPath(); g.ellipse(0, -s * .06, s * ring.rx, s * ring.ry, 0, 0, ring.arc); g.stroke();
      g.restore();
    });
    g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (art.station) {
      /* Tier 1: orbital station ring + docking lights + single dome */
      g.fillStyle = '#d9f4ff'; g.fillRect(-s * .16, -s * .3, s * .32, s * .3);
      g.strokeStyle = col; g.strokeRect(-s * .16, -s * .3, s * .32, s * .3);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + (o.fancy ? tt * .3 : 0);
        g.fillStyle = i % 2 ? '#ffd166' : '#eafaff';
        g.beginPath(); g.arc(Math.cos(a) * s * .72, -s * .06 + Math.sin(a) * s * .3, Math.max(1, s * .045), 0, 7); g.fill(); }
    }
    /* habitat dome cluster grows with tier */
    const domes = art.tier === 1 ? 1 : art.tier === 2 ? 3 : 2;
    for (let i = 0; i < domes; i++) {
      const dx = domes === 1 ? 0 : (i - (domes - 1) / 2) * s * .42;
      const dr = s * art.domeScale * (i === Math.floor(domes / 2) ? 1 : .68);
      const gr = g.createLinearGradient(dx, -dr, dx, s * .3);
      gr.addColorStop(0, '#e9fbff'); gr.addColorStop(1, shade(col, .45));
      g.fillStyle = gr; g.beginPath(); g.arc(dx, s * .14, dr, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = col; g.lineWidth = Math.max(1, s * .035); g.stroke();
    }
    /* skyline: seeded towers coloured by real buildings, taller each tier */
    const buildings = c.buildings || [];
    for (let i = 0; i < art.skyline; i++) {
      const bw = s * (.07 + hash(i, (c.q || 0) + (c.r || 0)) * .055);
      const bh = s * (.16 + hash(i + 7, c.r || 0) * .3) * (.55 + art.tier * .16);
      const bx = -s * .62 + (art.skyline === 1 ? s * .62 : i * s * 1.24 / (art.skyline - 1));
      const bc = buildings.length ? (BUILDING[buildings[i % buildings.length]] || '#8ad8ef') : '#8ad8ef';
      g.fillStyle = '#061522'; g.fillRect(bx - bw / 2 + 1, s * .5 - bh + 1, bw, bh);
      g.fillStyle = shade(bc, .8); g.fillRect(bx - bw / 2, s * .5 - bh, bw, bh);
      g.fillStyle = 'rgba(234,250,255,.92)';
      if (hash(i * 3, c.q || 0) > .35) g.fillRect(bx - bw * .22, s * .5 - bh * .72, Math.max(1, bw * .4), Math.max(1, s * .04));
    }
    if (art.beacon) { /* beacon spire, tiers 5-6 */
      g.strokeStyle = '#ffd166'; g.lineWidth = Math.max(1.4, s * .05);
      g.beginPath(); g.moveTo(0, s * .1); g.lineTo(0, -s * (art.jewel ? 1.05 : .85)); g.stroke();
      g.fillStyle = '#ffd166'; g.beginPath();
      g.arc(0, -s * (art.jewel ? 1.12 : .92), Math.max(1.6, s * .085), 0, 7); g.fill();
    }
    if (o.capital) { g.fillStyle = col; g.font = `${s * .5}px sans-serif`;
      g.textAlign = 'center'; g.fillText('★', 0, -s * .82); }
    g.restore();
    return art;
  }


  /* ── 12.33.0 Phase 5 unit silhouettes & banners (plan §8) ────────────
     Silhouette-first rule: role readable by shape alone, colour/banner
     secondary. One path table for the whole existing roster (34 ship
     designs, 40 ground units, 9 captain flagship classes, 7 enemy types)
     shared by TV drawFleet and phone drawShipModel. Sprites are baked
     into a small atlas per class×owner-colour at load / quality /
     palette change only; per-frame cost is drawImage + banner (plan §4).
     No per-frame path construction, no per-unit shadowBlur on the live
     layer (glow is baked into the sprite), LOD swaps detail, never
     identity: below 8px hexes a shape-coded pip stands in (scout =
     small needle pip, settler = round pip, dreadnought = big pip). */

  /* Hull families (unit space, nose +x). Family = role at a glance:
     needle scout, ark settler/civilian, dart escort, angular warship,
     massive capital, slab carrier, boxy constructor, cross support,
     ring psion/helix, blade stealth, jagged raider, organic choir/
     monster, chevron infantry, mech biped, barrel artillery, swarm
     drones, spire sensor/EW, claw shock troops, wing interceptor,
     tank armour, hero champion. */
  const HULL = {
    needle:  [[1.45,0],[.25,.16],[-.45,.3],[-.85,.62],[-.62,.05],[-1,0],[-.62,-.05],[-.85,-.62],[-.45,-.3],[.25,-.16]],
    dart:    [[1.25,0],[.45,.3],[-.1,.42],[-.55,.78],[-.8,.3],[-.6,0],[-.8,-.3],[-.55,-.78],[-.1,-.42],[.45,-.3]],
    angular: [[1.2,0],[.65,.34],[.15,.5],[-.3,.42],[-.7,.72],[-.92,.3],[-.72,0],[-.92,-.3],[-.7,-.72],[-.3,-.42],[.15,-.5],[.65,-.34]],
    massive: [[1.15,0],[.8,.3],[.55,.62],[.1,.52],[-.2,.88],[-.85,.75],[-.7,.22],[-1.05,0],[-.7,-.22],[-.85,-.75],[-.2,-.88],[.1,-.52],[.55,-.62],[.8,-.3]],
    slab:    [[.95,0],[.7,.3],[.7,.85],[-.6,.85],[-.88,.45],[-.88,-.45],[-.6,-.85],[.7,-.85],[.7,-.3]],
    ark:     [[1,0],[.72,.42],[.45,.78],[-.35,.88],[-.8,.55],[-.92,0],[-.8,-.55],[-.35,-.88],[.45,-.78],[.72,-.42]],
    boxy:    [[.9,0],[.62,.34],[.62,.8],[-.62,.8],[-.85,.4],[-.85,-.4],[-.62,-.8],[.62,-.8],[.62,-.34]],
    cross:   [[.95,0],[.55,.3],[.3,.3],[.3,.75],[-.55,.75],[-.8,.35],[-.8,-.35],[-.55,-.75],[.3,-.75],[.3,-.3],[.55,-.3]],
    ring:    [[1.05,0],[.5,.45],[.05,.8],[-.55,.7],[-.9,.25],[-.75,0],[-.9,-.25],[-.55,-.7],[.05,-.8],[.5,-.45]],
    blade:   [[1.4,0],[.1,.18],[-.5,.85],[-.38,.1],[-1.05,0],[-.38,-.1],[-.5,-.85],[.1,-.18]],
    jagged:  [[1.15,.08],[.55,.28],[.75,.72],[.15,.5],[-.25,.95],[-.45,.35],[-.95,.55],[-.7,.05],[-1,-.3],[-.5,-.28],[-.65,-.85],[-.1,-.5],[.35,-.8],[.45,-.3]],
    organic: [[1.1,0],[.6,.42],[.75,.78],[.15,.62],[-.3,.92],[-.55,.4],[-1.05,.55],[-.8,.05],[-1.05,-.55],[-.55,-.4],[-.3,-.92],[.15,-.62],[.75,-.78],[.6,-.42]],
    monster: [[1.05,0],[.7,.5],[.95,.95],[.3,.75],[-.15,1.05],[-.5,.55],[-1.1,.8],[-.85,.15],[-1.15,-.35],[-.6,-.5],[-.35,-1.05],[.2,-.8],[.9,-.95],[.65,-.45]],
    chevron: [[1,0],[.35,.55],[-.15,.35],[-.75,.8],[-.55,.15],[-.85,0],[-.55,-.15],[-.75,-.8],[-.15,-.35],[.35,-.55]],
    mech:    [[.75,0],[.45,.5],[.05,.42],[.1,.85],[-.4,.85],[-.35,.35],[-.8,.5],[-.85,-.5],[-.35,-.35],[-.4,-.85],[.1,-.85],[.05,-.42],[.45,-.5]],
    barrel:  [[.7,0],[.45,.42],[.05,.5],[-.55,.62],[-.85,.3],[-.7,0],[-.85,-.3],[-.55,-.62],[.05,-.5],[.45,-.42]],
    swarm:   [[.95,0],[.5,.45],[.85,.85],[.2,.6],[-.35,.9],[-.5,.35],[-.95,.6],[-.75,0],[-.95,-.6],[-.5,-.35],[-.35,-.9],[.2,-.6],[.85,-.85],[.5,-.45]],
    spire:   [[1.1,0],[.4,.28],[.15,.62],[-.35,.5],[-.75,.78],[-.6,.15],[-.9,0],[-.6,-.15],[-.75,-.78],[-.35,-.5],[.15,-.62],[.4,-.28]],
    claw:    [[1.1,0],[.6,.3],[.9,.75],[.25,.55],[-.2,.9],[-.45,.4],[-.9,.6],[-.7,0],[-.9,-.6],[-.45,-.4],[-.2,-.9],[.25,-.55],[.9,-.75],[.6,-.3]],
    wing:    [[1.3,0],[.35,.22],[-.25,.95],[-.6,.88],[-.45,.18],[-.95,0],[-.45,-.18],[-.6,-.88],[-.25,-.95],[.35,-.22]],
    tank:    [[.95,0],[.7,.45],[.35,.72],[-.5,.72],[-.85,.35],[-.85,-.35],[-.5,-.72],[.35,-.72],[.7,-.45]],
    hero:    [[1.15,0],[.45,.3],[.85,.75],[.3,.6],[.05,1],[-.3,.55],[-.9,.7],[-.65,.1],[-1,0],[-.65,-.1],[-.9,-.7],[-.3,-.55],[.05,-1],[.3,-.6],[.85,-.75],[.45,-.3]],
    lance:   [[1.35,0],[.7,.22],[.3,.5],[-.35,.45],[-.75,.7],[-.9,.25],[-.7,0],[-.9,-.25],[-.75,-.7],[-.35,-.45],[.3,-.5],[.7,-.22]],
    /* 12.35.0 Phase 7 New World families (plan §10): tendril Concord,
       pod Corsairs, bloom Mother, anvil Forge, hook Claimjumpers,
       furnace Kiln — body plans, not reskins. */
    tendril: [[.95,0],[.55,.3],[.8,.72],[.2,.5],[-.15,.95],[-.4,.4],[-1.05,.75],[-.7,.1],[-1.1,-.25],[-.55,-.35],[-.8,-.85],[-.2,-.5],[.35,-.8],[.6,-.3]],
    pod:     [[.9,.1],[.45,.55],[.7,.9],[.05,.65],[-.45,.85],[-.6,.3],[-1,.45],[-.8,0],[-1,-.45],[-.6,-.3],[-.45,-.85],[.05,-.65],[.7,-.9],[.45,-.55],[.9,-.1]],
    bloom:   [[1.15,0],[.75,.45],[1.05,.95],[.4,.7],[.15,1.15],[-.3,.65],[-.95,1],[-.7,.3],[-1.2,0],[-.7,-.3],[-.95,-1],[-.3,-.65],[.15,-1.15],[.4,-.7],[1.05,-.95],[.75,-.45]],
    anvil:   [[1,0],[.65,.28],[.65,.62],[.1,.62],[.1,.9],[-.7,.9],[-.95,.45],[-.95,-.45],[-.7,-.9],[.1,-.9],[.1,-.62],[.65,-.62],[.65,-.28]],
    hook:    [[1.2,.35],[.5,.4],[.75,.85],[.05,.55],[-.4,.8],[-.55,.25],[-1.05,.5],[-.75,-.05],[-1.05,-.6],[-.4,-.4],[.2,-.75],[.55,-.3],[1,-.15]],
    furnace: [[1.1,0],[.8,.45],[.55,.95],[0,.7],[-.45,1.05],[-.8,.55],[-1.1,.7],[-.9,0],[-1.1,-.7],[-.8,-.55],[-.45,-1.05],[0,-.7],[.55,-.95],[.8,-.45]]
  };
  /* LOD pip shape per family: identity survives at universe zoom. */
  const PIP = { needle: 'needle', blade: 'needle', ark: 'round', cross: 'round',
    boxy: 'block', tank: 'block', slab: 'block', massive: 'big', hero: 'big',
    jagged: 'jagged', claw: 'jagged', organic: 'organic', monster: 'organic',
    swarm: 'organic', chevron: 'chevron', wing: 'chevron', mech: 'mech',
    barrel: 'barrel', lance: 'barrel', ring: 'ring', spire: 'ring',
    dart: 'dart', angular: 'dart', tendril: 'organic', pod: 'organic',
    bloom: 'organic', anvil: 'block', hook: 'jagged', furnace: 'big' };

  /* Roster table: id -> [family, scale, width, glyph, role, detail].
     scale = screen presence ∝ threat (dreadnought >> scout); width =
     hull beam (settler ark is fat, scout needle is slim). detail =
     family hardware variant (turrets / domes / pods count). */
  const UNIT_ART = {
    /* starships (engine SHIP_DESIGNS) */
    gunboat: ['dart', .82, .62, '⚔', 'escort', 1],
    gunship: ['dart', .88, .68, '⚔', 'escort', 3], /* legacy design alias */
    frigate: ['dart', .92, .7, '⚔', 'escort', 2],
    scout_corvette: ['needle', .8, .36, '➤', 'scout', 1],
    destroyer: ['angular', 1, .72, '⚔', 'warship', 2],
    cruiser: ['angular', 1.12, .84, '⚔', 'warship', 3],
    heavy_cruiser: ['angular', 1.2, .92, '⚔', 'warship', 3],
    battlecruiser: ['massive', 1.32, .9, '⚔', 'capital', 3],
    battleship: ['massive', 1.45, 1, '⚔', 'capital', 4],
    dreadnought: ['massive', 1.55, 1.08, '☠', 'capital', 4],
    siege_cruiser: ['lance', 1.25, .7, '◎', 'siege', 2],
    carrier: ['slab', 1.3, 1, '⌑', 'carrier', 3],
    assault_cruiser: ['slab', 1.22, .92, '⬇', 'carrier', 2],
    captain_ship: ['angular', 1.18, .8, '★', 'flagship', 2],
    commander_ship: ['massive', 1.34, .94, '★', 'flagship', 3],
    command_vessel: ['ring', 1.28, .9, '★', 'flagship', 2],
    supply_convoy: ['ark', .9, .78, '▤', 'civilian', 2],
    supply_tender: ['ark', .84, .7, '▤', 'civilian', 1],
    colony_ship: ['ark', 1.25, .95, '⌂', 'settler', 3],
    ancient_interceptor: ['wing', 1.05, .95, '✧', 'interceptor', 1],
    skyfire_interceptor: ['wing', .95, .88, '➤', 'interceptor', 2],
    merchant_escort: ['dart', 1, .76, '⚖', 'escort', 2],
    missile_frigate: ['angular', .98, .66, '◎', 'warship', 4],
    stealth_frigate: ['blade', 1, .5, '◈', 'stealth', 1],
    survey_cruiser: ['needle', 1.12, .52, '⌖', 'scout', 2],
    survey_vessel: ['needle', .92, .44, '⌖', 'scout', 1],
    fleet_tender: ['cross', 1.08, .86, '✚', 'support', 2],
    repair_tender: ['cross', .98, .8, '⚒', 'support', 1],
    medevac_ship: ['cross', 1.02, .84, '✚', 'support', 3],
    orbital_bomber: ['dart', 1.02, .8, '⬇', 'strike', 3],
    void_seeker: ['ring', 1.18, .86, '✺', 'explorer', 1],
    electronic_warfare_ship: ['spire', 1, .68, '⌁', 'ew', 2],
    mining_ship: ['boxy', .95, .84, '⛏', 'constructor', 1],
    construction_vessel: ['boxy', 1.12, .9, '⚒', 'constructor', 2],
    autonomous_constructor: ['boxy', 1.24, .98, '⚒', 'constructor', 3],
    /* ground units (engine GROUND_UNITS): top-down glyph-in-silhouette */
    settler: ['ark', 1.1, .95, '⌂', 'settler', 3],
    scout: ['needle', .78, .36, '➤', 'scout', 1],
    explorer: ['needle', .88, .48, '⌖', 'scout', 2],
    rangers: ['chevron', .9, .8, '➤', 'infantry', 1],
    tidal_rangers: ['chevron', .92, .72, '⌁', 'infantry', 2],
    sky_lancers: ['wing', .95, .9, '➤', 'infantry', 1],
    orbital_rangers: ['chevron', 1, .85, '⬇', 'infantry', 3],
    marines: ['chevron', .95, .82, '⚔', 'infantry', 2],
    amphibious_marines: ['chevron', .97, .88, '◉', 'infantry', 2],
    orbital_drop: ['chevron', .9, .78, '⬇', 'infantry', 1],
    heavy_infantry: ['mech', .98, .9, '▣', 'mech', 2],
    void_guard: ['mech', 1.1, .95, '⬢', 'mech', 3],
    sentinel: ['mech', 1.02, .88, '▣', 'mech', 1],
    warclaw: ['claw', 1, .9, '⚔', 'shock', 2],
    tideguard: ['claw', .98, .84, '◉', 'shock', 1],
    broodweaver: ['swarm', .95, .9, '✥', 'swarm', 3],
    combat_drones: ['swarm', .9, .85, '✥', 'swarm', 2],
    assault_drones: ['swarm', .95, .88, '✥', 'swarm', 4],
    autonomous_sappers: ['swarm', .92, .82, '⚒', 'swarm', 1],
    engineer: ['boxy', .92, .85, '⚒', 'constructor', 1],
    defense_engineer: ['boxy', .96, .88, '▦', 'constructor', 2],
    combat_engineer_vehicle: ['tank', .98, .86, '⚒', 'armour', 1],
    beacon_tender: ['spire', .95, .7, '◉', 'support', 1],
    signal_jammers: ['spire', .88, .66, '⌁', 'ew', 1],
    electronic_warfare_vehicle: ['tank', .94, .8, '⌁', 'ew', 2],
    anomaly_surveyors: ['spire', .9, .62, '⌖', 'scout', 2],
    field_logistics: ['boxy', .94, .86, '▤', 'support', 2],
    medic: ['cross', .9, .8, '✚', 'support', 1],
    xenomedics: ['cross', .94, .84, '✚', 'support', 2],
    mechs: ['mech', 1.12, 1, '▣', 'mech', 2],
    recon_mech: ['mech', .95, .78, '➤', 'mech', 1],
    siege_mech: ['mech', 1.3, 1.1, '▣', 'mech', 4],
    lithic_colossus: ['jagged', 1.28, 1.05, '⬢', 'monster', 2],
    artillery: ['barrel', 1.05, .7, '◎', 'artillery', 1],
    mobile_artillery: ['barrel', 1.1, .76, '◎', 'artillery', 2],
    heavy_siege_tank: ['tank', 1.22, 1, '▰', 'armour', 3],
    anti_air: ['barrel', .92, .72, 'ϟ', 'artillery', 3],
    anti_armor_team: ['barrel', .88, .66, '⌖', 'artillery', 1],
    sniper_team: ['needle', .85, .4, '◎', 'scout', 3],
    hero: ['hero', 1.15, .95, '✹', 'hero', 1],
    miner: ['boxy', .9, .82, '⛏', 'constructor', 1],
    terraformer: ['ark', 1.02, .9, '♧', 'civilian', 2],
    /* captain flagship classes (engine CLASSES, design flagship_<cls>) */
    flagship_vanguard: ['massive', 1.35, 1, '⬢', 'flagship', 3],
    flagship_technician: ['boxy', 1.15, .9, '⌬', 'flagship', 2],
    flagship_infiltrator: ['blade', 1.2, .55, '◈', 'flagship', 1],
    flagship_medic: ['cross', 1.15, .9, '✚', 'flagship', 2],
    flagship_psion: ['ring', 1.2, .9, '✺', 'flagship', 1],
    flagship_builder: ['boxy', 1.2, .95, '⚒', 'flagship', 3],
    flagship_merchant: ['ark', 1.15, .88, '⚖', 'flagship', 2],
    flagship_settler: ['ark', 1.25, .98, '⌂', 'flagship', 3],
    flagship_scout: ['needle', 1.15, .42, '➤', 'flagship', 1],
    /* enemy / faction / monster roster (engine UNITS) */
    drone: ['organic', .72, .8, '◈', 'monster', 1],
    spitter: ['organic', .88, .72, '◈', 'monster', 2],
    brood: ['organic', 1.15, 1.05, '◈', 'monster', 3],
    raider: ['jagged', .9, .85, '⬟', 'raider', 1],
    corsair: ['jagged', 1.08, .95, '⬟', 'raider', 2],
    patrol: ['ring', 1, .85, '⬢', 'patrol', 1],
    leviathan: ['monster', 1.6, 1.15, '✹', 'monster', 4],
    /* 12.35.0 Phase 7 roster (engine UNITS) */
    concord_tender: ['tendril', 1.05, .95, '♧', 'support', 2],
    spore_corsair: ['pod', .95, .9, '✿', 'raider', 2],
    mother_of_gardens: ['bloom', 2.1, 1.35, '♧', 'monster', 4],
    forge_mercenary: ['anvil', 1.12, .95, '⚒', 'warship', 3],
    claimjumper: ['hook', .92, .8, '⚓', 'raider', 1],
    kiln: ['furnace', 1.95, 1.3, '♨', 'monster', 4],
    unknown: ['dart', .9, .6, '?', 'unknown', 0]
  };
  /* Faction silhouette grammar: owner reads before colour does (§8).
     Choir = organic curves/spines, Syndicate = sharp asymmetric blades,
     Helix = clean rings/arcs, refugees = civilian ark, player = naval. */
  const GRAMMAR = { choir: 'organic', syndicate: 'jagged', helix: 'ring',
    leviathan: 'organic', refugees: 'ark', terran: 'naval', unknown: 'unknown',
    /* 12.35.0: Concord tendrils, Forge anvil-plates */
    mycelial: 'organic', spore: 'organic', forge: 'anvil', claimjumpers: 'jagged' };

  function unitArt(fleet, opts) {
    const o = opts || {}, f = (fleet && typeof fleet === 'object') ? fleet : { design: fleet };
    let id = String(o.id || f.unitType || f.unitDesign || f.design || '').toLowerCase();
    /* display-name aliases (public fleets carry names, not type ids) */
    const NAME_ID = { 'mother of gardens': 'mother_of_gardens', 'the kiln': 'kiln',
      'spore corsair': 'spore_corsair', 'concord seed-tender': 'concord_tender',
      'forge clan mercenary': 'forge_mercenary', 'claimjumper tug': 'claimjumper',
      'void leviathan': 'leviathan' };
    if (!id && f.cls && f.cls !== 'Unit') id = 'flagship_' + String(f.cls).toLowerCase();
    if (!id && f.type) id = NAME_ID[String(f.type).toLowerCase()] || String(f.type).toLowerCase();
    if (UNIT_ART[id] == null && f.cls) id = 'flagship_' + String(f.cls).toLowerCase();
    if (UNIT_ART[id] == null) id = 'unknown';
    const [family, scale, width, glyph, role, detail] = UNIT_ART[id];
    const owner = o.owner || f.owner || 'terran';
    const grammar = GRAMMAR[owner] || 'naval';
    const flagship = role === 'flagship' || !!f.commander || id.startsWith('flagship_');
    const hull = HULL[family].map(p => [+(p[0] * scale).toFixed(3), +(p[1] * width * scale).toFixed(3)]);
    const xs = hull.map(p => p[0]), ys = hull.map(p => p[1]);
    return { id, family, scale, width, glyph, role, detail, owner, grammar,
      flagship, ground: f.domain === 'ground' || !!f.unitDesign,
      pip: PIP[family], hull,
      aspect: (Math.max(...xs) - Math.min(...xs)) / Math.max(.01, Math.max(...ys) - Math.min(...ys)) };
  }

  /* Vector silhouette on any 2D context, centred at 0,0 nose +x, r =
     base radius px. Used to bake atlas sprites and as phone fallback.
     opts {detail (hardware on/off), glow (bake only), time, reduced}. */
  function drawUnitSilhouette(g, art, r, color, opts) {
    const o = opts || {}, col = color || '#63eaff', fam = art.family;
    const detail = o.detail !== false;
    g.save();
    if (o.glow) { g.shadowColor = col; g.shadowBlur = r * .35; }
    const hullGrad = g.createLinearGradient(-r, -r * .7, r, r * .7);
    if (fam === 'monster') { /* menacing dark body, not a white-red wash */
      hullGrad.addColorStop(0, '#4a0d1c'); hullGrad.addColorStop(.45, shade(col, .55));
      hullGrad.addColorStop(1, '#12030a');
    } else {
    hullGrad.addColorStop(0, '#f5fdff'); hullGrad.addColorStop(.25, col);
    hullGrad.addColorStop(.62, shade(col, .72)); hullGrad.addColorStop(1, '#101e30'); }
    g.fillStyle = hullGrad; g.strokeStyle = '#eafaff';
    g.lineWidth = Math.max(1, r * .07); g.lineJoin = 'round';
    g.beginPath();
    art.hull.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * r, p[1] * r));
    g.closePath(); g.fill(); g.shadowBlur = 0; g.stroke();
    /* faction grammar overlay: shape language, not just colour */
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(1, r * .08);
    if (art.grammar === 'organic' && fam !== 'organic' && fam !== 'monster') {
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * .5, 0);
        g.quadraticCurveTo(-r * .2, s * r * .95, -r * 1.05, s * r * .35); g.stroke(); }
    } else if (art.grammar === 'jagged' && fam !== 'jagged') {
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-r * .1, s * r * .3);
        g.lineTo(-r * .75, s * r * 1.05); g.lineTo(-r * .55, s * r * .25);
        g.closePath(); g.fill(); }
      g.fillStyle = '#ff3b5c'; /* raider red running lights */
      for (const s of [-1, 1]) { g.beginPath(); g.arc(r * .35, s * r * .42, Math.max(1, r * .07), 0, 7); g.fill(); }
      g.fillStyle = col;
    } else if (art.grammar === 'ring' && fam !== 'ring') {
      g.beginPath(); g.ellipse(0, 0, r * 1.12, r * .52, -.3, 0, 7); g.stroke();
    } else if (art.grammar === 'ark' && fam !== 'ark') {
      g.beginPath(); g.arc(-r * .15, 0, r * .34, 0, 7); g.stroke();
    }
    if (detail) {
      const d = art.detail || 1;
      g.strokeStyle = 'rgba(234,250,255,.85)'; g.fillStyle = 'rgba(234,250,255,.92)';
      g.lineWidth = Math.max(1, r * .07);
      if (fam === 'needle' || fam === 'blade') { /* sensor prongs */
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * .55, s * r * .1);
          g.lineTo(r * 1.35, s * r * .3); g.stroke(); }
        g.beginPath(); g.arc(r * .1, 0, r * .13, 0, 7); g.fill();
      } else if (fam === 'ark') { /* habitat domes: precious civilian */
        for (let i = 0; i < d; i++) { const dx = (i - (d - 1) / 2) * r * .42;
          g.beginPath(); g.arc(dx, 0, r * .24, 0, 7); g.stroke();
          g.beginPath(); g.arc(dx, 0, r * .09, 0, 7); g.fill(); }
      } else if (fam === 'slab') { /* flat deck + hangar mouth + escort specks */
        g.strokeRect(-r * .55, -r * .5, r * 1.15, r);
        g.fillStyle = '#0a1626'; g.fillRect(r * .18, -r * .2, r * .42, r * .4);
        g.fillStyle = 'rgba(234,250,255,.92)';
        for (let i = 0; i < d; i++) g.fillRect(-r * .45 + i * r * .3, -r * .62, r * .12, r * .12);
      } else if (fam === 'boxy' || fam === 'tank') { /* crane / arms / hazard stripes */
        g.beginPath(); g.moveTo(-r * .2, -r * .4); g.lineTo(r * .75, -r * .95);
        g.moveTo(-r * .2, r * .4); g.lineTo(r * .75, r * .95); g.stroke();
        g.strokeStyle = '#ffd166';
        for (let i = 0; i < d; i++) { g.beginPath();
          g.moveTo(-r * .55 + i * r * .28, r * .55); g.lineTo(-r * .35 + i * r * .28, r * .2); g.stroke(); }
        g.fillStyle = col; g.fillRect(-r * .62, -r * .22, r * .4, r * .44);
      } else if (fam === 'cross') { /* support cross, readable in any palette */
        g.strokeStyle = '#fff0b0'; g.lineWidth = Math.max(1.6, r * .16);
        g.beginPath(); g.moveTo(-r * .1, -r * .42); g.lineTo(-r * .1, r * .42);
        g.moveTo(-r * .42, 0); g.lineTo(r * .22, 0); g.stroke();
      } else if (fam === 'ring') { /* clean arcs */
        g.strokeStyle = col;
        g.beginPath(); g.ellipse(-r * .1, 0, r * .62, r * .3, -.3, 0, 7); g.stroke();
        g.beginPath(); g.ellipse(-r * .1, 0, r * .42, r * .2, -.3, 0, 7); g.stroke();
        g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(r * .45, 0, r * .11, 0, 7); g.fill();
      } else if (fam === 'organic' || fam === 'monster' || fam === 'swarm') {
        /* no straight hull lines: eye, spines, tentacle stubs / swarm dots */
        const tt = o.reduced ? 0 : (Number(o.time) || 0);
        g.strokeStyle = col;
        const n = fam === 'monster' ? 9 : fam === 'swarm' ? 7 : 5;
        for (let i = 0; i < n; i++) { const a = i / n * 6.283 + (fam === 'monster' ? tt * .15 : 0);
          const wob = o.reduced ? 0 : Math.sin(tt * 2 + i * 1.7) * .12;
          g.beginPath(); g.moveTo(Math.cos(a) * r * .55, Math.sin(a) * r * .55);
          g.quadraticCurveTo(Math.cos(a + wob) * r * .95, Math.sin(a + wob) * r * .95,
            Math.cos(a + wob * 2) * r * 1.22, Math.sin(a + wob * 2) * r * 1.22); g.stroke(); }
        g.fillStyle = '#fff0f4'; g.beginPath(); g.arc(r * .15, 0, r * .2, 0, 7); g.fill();
        g.fillStyle = '#290715'; g.beginPath(); g.arc(r * .22, 0, r * .09, 0, 7); g.fill();
        if (fam === 'swarm') { g.fillStyle = col;
          for (let i = 0; i < d + 3; i++) { const a = i * 2.4;
            g.beginPath(); g.arc(Math.cos(a) * r * .72, Math.sin(a) * r * .72, r * .1, 0, 7); g.fill(); } }
      } else if (fam === 'jagged' || fam === 'claw') { /* patched plating */
        g.strokeStyle = 'rgba(10,16,26,.75)';
        for (let i = 0; i < d + 1; i++) { g.beginPath();
          g.moveTo(-r * .5 + i * r * .3, -r * .45); g.lineTo(-r * .25 + i * r * .3, r * .45); g.stroke(); }
        g.fillStyle = '#ff3b5c';
        for (const s of [-1, 1]) { g.beginPath(); g.arc(r * .5, s * r * .3, Math.max(1, r * .07), 0, 7); g.fill(); }
      } else if (fam === 'chevron') { /* infantry chevrons, not circles+letters */
        g.strokeStyle = '#eafaff'; g.lineWidth = Math.max(1.4, r * .13);
        for (let i = 0; i < Math.min(3, d + 1); i++) { const dx = r * (.35 - i * .34);
          g.beginPath(); g.moveTo(dx - r * .22, -r * .42); g.lineTo(dx + r * .18, 0);
          g.lineTo(dx - r * .22, r * .42); g.stroke(); }
      } else if (fam === 'mech') { /* biped block: torso, legs, eye */
        g.fillStyle = shade(col, .55);
        for (const s of [-1, 1]) g.fillRect(-r * .55, s * r * .55 - r * .14, r * .75, r * .28);
        g.fillStyle = '#eafaff'; g.beginPath(); g.arc(r * .25, 0, r * .16, 0, 7); g.fill();
        g.strokeStyle = col; g.beginPath(); g.moveTo(r * .4, 0); g.lineTo(r * 1.05, 0); g.stroke();
      } else if (fam === 'barrel' || fam === 'lance') { /* long barrel */
        g.strokeStyle = '#f4fbff'; g.lineWidth = Math.max(1.6, r * .15);
        for (let i = 0; i < Math.min(2, d); i++) { const dy = (i - (Math.min(2, d) - 1) / 2) * r * .34;
          g.beginPath(); g.moveTo(-r * .1, dy); g.lineTo(r * 1.45, dy * 1.4); g.stroke(); }
        g.fillStyle = col; g.beginPath(); g.arc(-r * .3, 0, r * .22, 0, 7); g.fill();
      } else if (fam === 'spire') { /* sensor mast + dish arcs */
        g.strokeStyle = col; g.beginPath(); g.moveTo(-r * .2, 0); g.lineTo(r * .55, 0); g.stroke();
        for (let i = 0; i < d; i++) { g.beginPath();
          g.arc(r * .55, 0, r * (.3 + i * .24), -.9, .9); g.stroke(); }
        g.fillStyle = '#eafaff'; g.beginPath(); g.arc(r * .55, 0, r * .1, 0, 7); g.fill();
      } else if (fam === 'wing') { /* swept interceptor wings */
        g.strokeStyle = col;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * .3, s * r * .15);
          g.lineTo(-r * .55, s * r * 1.05); g.stroke(); }
        g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(r * .35, 0, r * .11, 0, 7); g.fill();
      } else if (fam === 'hero') {
        g.fillStyle = '#ffd166'; g.font = `900 ${r * .95}px sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✹', 0, 0);
      } else { /* dart / angular / massive: turrets + armoured spine */
        g.strokeStyle = 'rgba(234,250,255,.7)';
        g.beginPath(); g.moveTo(-r * .65, 0); g.lineTo(r * .7, 0); g.stroke();
        g.fillStyle = shade(col, .5); g.strokeStyle = '#eafaff';
        for (let i = 0; i < d; i++) { const dx = r * (.45 - i * .38);
          g.beginPath(); g.arc(dx, 0, r * .17, 0, 7); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(dx, -r * .1); g.lineTo(dx + r * .42, -r * .3);
          g.moveTo(dx, r * .1); g.lineTo(dx + r * .42, r * .3); g.stroke(); }
        if (fam === 'massive') { /* broadside batteries */
          g.fillStyle = '#fff0b0';
          for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
            g.fillRect(-r * .5 + i * r * .42, s * r * .72 - r * .07, r * .2, r * .14);
        }
      }
      if (art.flagship) { /* banner fin + brighter rim: findable instantly */
        g.fillStyle = '#ffd166'; g.strokeStyle = '#ffd166';
        g.beginPath(); g.moveTo(-r * .15, 0); g.lineTo(-r * .75, -r * .72);
        g.lineTo(-r * .45, 0); g.closePath(); g.fill();
        g.font = `900 ${r * .62}px sans-serif`; g.textAlign = 'center';
        g.textBaseline = 'middle'; g.fillText('★', r * .05, -r * .78);
      }
    }
    g.restore();
    return art;
  }

  /* Sprite atlas: bake per id×grammar×colour×cell on first use (load /
     quality / palette change = caller clears). LRU cap keeps projector
     memory trivial (~20-90 sprites × 128² worst case, capped). */
  function createUnitAtlas(makeCanvas, opts) {
    const o = opts || {}, cell = o.cell || 128, cap = o.cap || 192;
    const cache = new Map();
    const stats = { bakes: 0, hits: 0 };
    return {
      cell, stats,
      get size() { return cache.size; },
      clear() { cache.clear(); },
      get(art, color, detail) {
        const key = [art.id, art.grammar, color, cell, detail === false ? 0 : 1].join('|');
        const hit = cache.get(key);
        if (hit) { stats.hits++; cache.delete(key); cache.set(key, hit); return hit; }
        if (typeof makeCanvas !== 'function') return null;
        const c = makeCanvas(cell, cell);
        if (!c || !c.getContext) return null;
        const g = c.getContext('2d');
        /* 12.38.1 (Karl: Leviathan = red square): big-scale art (hull +
           tentacles ~1.35x) overflowed the atlas cell and clipped into
           a solid block. Fit the bake inside the cell, transparent bg. */
        const fit = Math.min(1, 1.45 / Math.max(1, (art.scale || 1) * 1.35));
        c.sfFit = fit;
        g.clearRect(0, 0, cell, cell);
        g.save(); g.translate(cell / 2, cell / 2);
        drawUnitSilhouette(g, art, cell * .32 * fit, color,
          { detail: detail !== false, glow: !!o.glow, reduced: true });
        g.restore();
        stats.bakes++;
        cache.set(key, c);
        while (cache.size > cap) cache.delete(cache.keys().next().value);
        return c;
      }
    };
  }

  /* Minimum couch size + LOD. effPx = hex size in device px;
     deviceScale = device px per world unit (cam.z on TV, 1 on phone).
     Galaxy/action zoom: model never below ~14 device px across.
     Below 8px hexes: shape-coded pip, sized by class. */
  function unitLod(art, r, effPx, deviceScale) {
    const ds = Math.max(.01, Number(deviceScale) || 1), eff = Number(effPx);
    if (Number.isFinite(eff) && eff < 8) {
      const pipPx = 5 + art.scale * 4.5; /* scout ~8.5px, dreadnought ~12px, leviathan ~13.5px */
      return { mode: 'pip', r: pipPx / 2 / ds, devicePx: pipPx, pip: art.pip };
    }
    const rEff = Math.max(r * art.scale, 7 / ds);
    return { mode: 'model', r: rEff, devicePx: 2 * rEff * ds, pip: art.pip };
  }

  function drawUnitPip(g, art, r, color) {
    g.save(); g.fillStyle = color; g.strokeStyle = '#eafaff';
    g.lineWidth = Math.max(1, r * .22); g.lineJoin = 'round';
    g.beginPath();
    const P = art.pip;
    if (P === 'round') g.arc(0, 0, r * .92, 0, 7);
    else if (P === 'block' || P === 'mech') g.rect(-r * .85, -r * .85, r * 1.7, r * 1.7);
    else if (P === 'needle' || P === 'dart' || P === 'barrel')
      { g.moveTo(r * 1.25, 0); g.lineTo(-r * .8, r * .55); g.lineTo(-r * .45, 0); g.lineTo(-r * .8, -r * .55); g.closePath(); }
    else if (P === 'chevron')
      { g.moveTo(r, 0); g.lineTo(-r * .2, r * .8); g.lineTo(-r * .75, r * .8); g.lineTo(-r * .1, 0); g.lineTo(-r * .75, -r * .8); g.lineTo(-r * .2, -r * .8); g.closePath(); }
    else if (P === 'ring') { g.arc(0, 0, r * .9, 0, 7); }
    else { /* big / jagged / organic: star blob, points = menace */
      const n = P === 'big' ? 4 : 7;
      for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2;
        const rr = i % 2 ? r * .55 : r * 1.05;
        g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath();
    }
    g.fill(); g.stroke();
    if (P === 'ring' || P === 'mech') { g.fillStyle = '#0a1626';
      g.beginPath(); g.arc(0, 0, r * .38, 0, 7); g.fill(); }
    g.restore();
  }

  /* Per-frame unit draw: drawImage from atlas + optional live flame.
     Falls back to vector silhouette when no atlas (phone first paint /
     headless). Returns the LOD decision for tests/banners. */
  function drawUnit(g, x, y, r, art, color, opts) {
    const o = opts || {};
    const lod = unitLod(art, r, o.effPx, o.deviceScale);
    g.save(); g.translate(x, y);
    if (o.alpha != null) g.globalAlpha = o.alpha;
    if (lod.mode === 'pip') { g.rotate(o.angle || 0); drawUnitPip(g, art, lod.r, color); g.restore(); return lod; }
    g.rotate(o.angle || 0);
    if (o.flame && !o.reduced && art.family !== 'organic' && art.family !== 'monster') {
      const fl = .7 + .3 * Math.sin((Number(o.time) || 0) * 18 + x * .01);
      g.fillStyle = color; g.globalAlpha = (o.alpha == null ? 1 : o.alpha) * .75;
      g.beginPath(); g.moveTo(-lod.r * .78, lod.r * .2);
      g.lineTo(-lod.r * (1.15 + .45 * fl), 0); g.lineTo(-lod.r * .78, -lod.r * .2);
      g.closePath(); g.fill(); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    }
    const sprite = o.atlas ? o.atlas.get(art, color, o.detail) : null;
    if (sprite) {
      const cell = o.atlas.cell || 128, half = lod.r / (.32 * (sprite.sfFit || 1)); /* bake r = cell*.32*fit */
      g.drawImage(sprite, -half, -half, half * 2, half * 2);
      void cell;
    } else {
      drawUnitSilhouette(g, art, lod.r, color,
        { detail: o.detail, time: o.time, reduced: o.reduced });
    }
    g.restore();
    return lod;
  }

  /* Banner data: owner colour field + role glyph + HP integrated into
     the pennant edge + status pips. Shape-coded for colour-blind play:
     player = swallowtail pennant, hostile = jagged pennant, neutral =
     square, flagship = gold star fin; HP bar is tick-segmented so it
     reads without colour. Priority joins the label-manager scale. */
  function unitBanner(fleet, art, opts) {
    const o = opts || {}, f = fleet || {};
    const hpPct = f.hp == null || !(f.maxHp > 0) ? null
      : clamp(Number(f.hp) / Number(f.maxHp), 0, 1);
    const shieldPct = f.maxShield > 0 ? clamp(Number(f.shield || 0) / f.maxShield, 0, 1) : 0;
    const status = [];
    if (f.fort >= 3) status.push({ id: 'fortified', glyph: '⛨', color: '#8df5b7' });
    if (f.cloak) status.push({ id: 'cloaked', glyph: '◌', color: '#b28bff' });
    if (f.stun) status.push({ id: 'stunned', glyph: 'ϟ', color: '#ffe36a' });
    if (f.orders && f.orders.mode && f.orders.mode !== 'none')
      status.push({ id: 'orders', glyph: '➤', color: '#63eaff' });
    if (o.ready) status.push({ id: 'ready', glyph: '✓', color: '#6cf0bc' });
    if (f.cargoCount > 0 || (f.cargo && f.cargo.length))
      status.push({ id: 'cargo', glyph: '▤', color: '#ffd166' });
    if (f.nem) status.push({ id: 'nemesis', glyph: '☠', color: '#ffd166' });
    const hostile = !!o.hostile || ['choir', 'syndicate', 'leviathan'].includes(f.owner) || !!f.nem;
    const threat = hostile || art.role === 'monster' || art.role === 'raider';
    const priority = art.id === 'leviathan' ? 10 : f.nem ? 9 : art.flagship ? 8
      : threat ? 6 : (art.role === 'settler' || art.role === 'civilian') ? 6
      : f.owner === 'terran' ? 5 : 3;
    return { glyph: art.glyph, hpPct, shieldPct, status, hostile, threat,
      flagship: art.flagship, priority,
      shape: art.flagship ? 'flagship' : hostile ? 'jagged'
        : f.owner === 'terran' ? 'swallowtail' : 'square',
      text: art.glyph + (hpPct == null ? '' : ' ' + Math.round(hpPct * 100) + '%')
        + status.map(s => ' ' + s.glyph).join('') };
  }

  /* Pennant above the model, screen-constant size (deviceScale).
     Universe LOD: only flagship/threat banners survive (§6). */
  function drawUnitBanner(g, x, y, r, banner, color, opts) {
    const o = opts || {}, ds = Math.max(.01, Number(o.deviceScale) || 1);
    const eff = Number(o.effPx);
    if (Number.isFinite(eff) && eff < 8 && !banner.flagship && !banner.threat) return false;
    const u = 1 / ds; /* one device px in world units */
    const w = 24 * u, h = 14 * u, top = y - r - 20 * u, left = x - w / 2;
    g.save();
    if (o.alpha != null) g.globalAlpha = o.alpha;
    g.strokeStyle = 'rgba(234,250,255,.85)'; g.lineWidth = Math.max(u, r * .04);
    g.beginPath(); g.moveTo(x, y - r * .55); g.lineTo(x, top + h); g.stroke(); /* pole */
    g.fillStyle = color; g.strokeStyle = '#020914'; g.lineWidth = 1.2 * u;
    g.beginPath();
    if (banner.shape === 'jagged') {
      g.moveTo(left, top); g.lineTo(left + w, top + h * .18); g.lineTo(left + w * .82, top + h * .5);
      g.lineTo(left + w, top + h * .82); g.lineTo(left, top + h);
    } else if (banner.shape === 'swallowtail' || banner.shape === 'flagship') {
      g.moveTo(left, top); g.lineTo(left + w, top); g.lineTo(left + w * .78, top + h / 2);
      g.lineTo(left + w, top + h); g.lineTo(left, top + h);
    } else { g.rect(left, top, w, h); }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#020914'; g.font = `900 ${11 * u}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(banner.glyph, x - w * .08, top + h * .46);
    if (banner.flagship) { g.fillStyle = '#ffd166';
      g.font = `900 ${13 * u}px sans-serif`; g.fillText('★', left + w + 6 * u, top + h * .4); }
    /* HP integrated into banner edge: tick-segmented, colour-independent */
    const hp = banner.hpPct == null ? 1 : banner.hpPct;
    g.fillStyle = 'rgba(2,9,20,.92)'; g.fillRect(left, top + h, w, 4 * u);
    g.fillStyle = banner.hpPct == null ? '#a9b9c8' : hp < .35 ? '#ff647f' : '#6cf0bc';
    g.fillRect(left, top + h, w * hp, 4 * u);
    g.fillStyle = 'rgba(2,9,20,.9)';
    for (let i = 1; i < 4; i++) g.fillRect(left + w * i / 4 - .5 * u, top + h, 1 * u, 4 * u);
    if (banner.shieldPct > 0) { g.fillStyle = '#7ec8ff';
      g.fillRect(left, top - 3 * u, w * banner.shieldPct, 2.4 * u); }
    banner.status.slice(0, 4).forEach((s, i) => {
      const px = x + (i - (Math.min(4, banner.status.length) - 1) / 2) * 11 * u;
      const py = top + h + 11 * u;
      g.fillStyle = 'rgba(2,9,20,.9)'; g.beginPath(); g.arc(px, py, 5.2 * u, 0, 7); g.fill();
      g.strokeStyle = s.color; g.lineWidth = 1.1 * u; g.stroke();
      g.fillStyle = s.color; g.font = `900 ${8 * u}px sans-serif`;
      g.fillText(s.glyph, px, py + .5 * u);
    });
    g.restore();
    return true;
  }


  /* ── 12.34.0 Phase 6 minimap: continents at a glance (plan §7/§8) ──
     One shared model for TV + phone. Galaxy silhouettes come from the
     baked 40x24 masks the server already ships (discovered galaxies
     only); undiscovered galaxies are fogged smudges — centre/radius/
     hue, no silhouette, no name (spoiler control, plan §7). Territory
     washes aggregate owned hexes to mask cells. The static picture is
     baked once per state signature into a small offscreen canvas;
     per-redraw cost is one drawImage + viewport rect + a few pips.
     Redraw happens on state/camera change only, never per frame. */
  const MINIMAP = { maskW: 40, maskH: 24, bakeW: 480, bakeH: 288 };
  /* Hex -> normalized minimap coords. Mask cell (mx,my) covers cols
     mx*3..mx*3+2 (col = q + floor(r/2)) and rows my*3..my*3+2, so
     x = (q + r/2) / 120, y = r / 72 lines up with the mask bake. */
  const minimapPoint = (q, r) => ({ x: (q + r / 2) / 120, y: r / 72 });
  const minimapHexAt = (nx, ny) => {
    const r = Math.max(0, Math.min(71, Math.round(ny * 72)));
    const q = Math.max(-Math.floor(r / 2), Math.min(119 - Math.floor(r / 2),
      Math.round(nx * 120 - r / 2)));
    return { q, r };
  };
  function minimapModel(state) {
    const gals = (state && state.universeMap && state.universeMap.galaxies) || [];
    const galaxies = gals.map(gal => {
      const cells = [];
      if (gal.discovered && gal.mask) {
        for (let my = 0; my < MINIMAP.maskH; my++) {
          const row = gal.mask[my] || '';
          for (let mx = 0; mx < MINIMAP.maskW; mx++) {
            const ch = row[mx];
            if (ch === '#' || ch === '+') cells.push({ mx, my, core: ch === '#' });
          }
        }
      }
      const c = gal.centre ? minimapPoint(gal.centre.q, gal.centre.r) : { x: .5, y: .5 };
      return { id: gal.id, role: gal.role, name: gal.discovered ? gal.name : null,
        hue: gal.hue == null ? 195 : gal.hue, discovered: !!gal.discovered,
        cells, centre: c, smudgeR: Math.max(.045, (gal.radius || 8) / 120) };
    });
    /* Territory wash: owned hexes aggregated to mask cells per owner. */
    const washMap = new Map();
    for (const k in (state && state.tiles) || {}) {
      const t = state.tiles[k];
      if (!t || !t.o) continue;
      const comma = k.indexOf(',');
      const q = Number(k.slice(0, comma)), r = Number(k.slice(comma + 1));
      if (!Number.isFinite(q) || !Number.isFinite(r)) continue;
      const mx = Math.floor((q + Math.floor(r / 2)) / 3), my = Math.floor(r / 3);
      if (mx < 0 || mx >= MINIMAP.maskW || my < 0 || my >= MINIMAP.maskH) continue;
      const key = mx + ',' + my + '|' + t.o;
      washMap.set(key, (washMap.get(key) || 0) + 1);
    }
    const territory = [...washMap.entries()].map(([key, n]) => {
      const [cell, owner] = key.split('|'), [mx, my] = cell.split(',').map(Number);
      return { mx, my, owner, n };
    });
    const capitals = ((state && state.colonies) || [])
      .filter(c => c.capital || (c.tier || 1) >= 4)
      .map(c => ({ ...minimapPoint(c.q, c.r), ownerPid: c.ownerPid || null,
        ownerFaction: c.ownerFaction || null, tier: c.tier || 1, capital: !!c.capital }));
    const pips = ((state && state.fleets) || [])
      .filter(f => f.hp > 0 && (f.owner === 'terran' || f.owner === 'leviathan' || f.type === 'leviathan'))
      .map(f => ({ ...minimapPoint(f.q, f.r), threat: f.owner === 'leviathan' || f.type === 'leviathan',
        playerId: f.playerId || null, flagship: !!f.flagship }));
    /* 12.35.0 Phase 7: crossing expeditions as dotted arcs on the
       continent reader — origin, current position, destination. */
    const arcs = (((state && state.newWorld) || {}).crossings || [])
      .filter(c => c.status === 'crossing')
      .map(c => ({ from: minimapPoint(c.origin.q, c.origin.r),
        cur: minimapPoint(c.current.q, c.current.r),
        to: minimapPoint(c.dest.q, c.dest.r),
        progress: c.progress, supply: c.supply, toGal: c.toGal }));
    return { galaxies, territory, capitals, pips, arcs,
      multi: !!(state && state.universeMap && state.universeMap.multi) };
  }
  /* Signature of everything the bake shows: rebake only when this moves. */
  function minimapSig(state) {
    const m = minimapModel(state);
    return m.galaxies.map(g => g.id + ':' + (g.discovered ? 1 : 0) + ':' + g.hue + ':' + g.cells.length).join(',')
      + '|' + m.territory.map(t => t.mx + ',' + t.my + t.owner + t.n).join(';')
      + '|' + m.capitals.length + '|' + m.pips.map(p => p.x.toFixed(3) + ',' + p.y.toFixed(3) + (p.threat ? '!' : '')).join(';');
  }
  /* Bake silhouettes + smudges + territory wash into a reusable canvas.
     makeCanvas(w,h) is injected so headless tests can record the bake. */
  function bakeMinimap(state, makeCanvas, ownerColor) {
    const model = minimapModel(state);
    const c = makeCanvas(MINIMAP.bakeW, MINIMAP.bakeH);
    const g = c.getContext('2d');
    const W = MINIMAP.bakeW, H = MINIMAP.bakeH;
    const cw = W / MINIMAP.maskW, ch = H / MINIMAP.maskH;
    g.fillStyle = '#02050d'; g.fillRect(0, 0, W, H); /* deep-void ocean */
    for (const gal of model.galaxies) {
      if (gal.discovered) {
        for (const cell of gal.cells) {
          g.fillStyle = `hsla(${gal.hue},85%,${cell.core ? 62 : 48}%,${cell.core ? .5 : .3})`;
          g.fillRect(cell.mx * cw - .5, cell.my * ch - .5, cw + 1, ch + 1);
        }
      } else {
        /* Fogged distant galaxy: unresolved-signal smudge, no outline. */
        const cx = gal.centre.x * W, cy = gal.centre.y * H, rad = gal.smudgeR * W;
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr.addColorStop(0, `hsla(${gal.hue},80%,65%,.42)`);
        gr.addColorStop(.6, `hsla(${gal.hue},80%,55%,.16)`);
        gr.addColorStop(1, `hsla(${gal.hue},80%,55%,0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
      }
    }
    for (const t of model.territory) {
      const col = ownerColor ? ownerColor(t.owner) : '#63eaff';
      g.fillStyle = col + '66';
      g.fillRect(t.mx * cw, t.my * ch, cw, ch);
    }
    return { canvas: c, model, sig: minimapSig(state) };
  }
  /* Viewport rectangle in normalized coords, clamped to the map. */
  function minimapViewport(cx, cy, halfW, halfH) {
    const x0 = Math.max(0, Math.min(1, cx - halfW)), x1 = Math.max(0, Math.min(1, cx + halfW));
    const y0 = Math.max(0, Math.min(1, cy - halfH)), y1 = Math.max(0, Math.min(1, cy + halfH));
    return { x: x0, y: y0, w: Math.max(.012, x1 - x0), h: Math.max(.012, y1 - y0) };
  }
  /* Draw a baked minimap + live bits (capitals, pips, viewport, D-pad
     cursor) into any 2D context at w x h. No shadowBlur: cheap. */
  function drawMinimap(g, w, h, bake, opts = {}) {
    if (!g || !bake || !bake.canvas) return false;
    g.save();
    g.fillStyle = '#02050d'; g.fillRect(0, 0, w, h);
    g.drawImage(bake.canvas, 0, 0, w, h);
    const model = bake.model;
    for (const c of model.capitals) {
      const col = opts.capitalColor ? opts.capitalColor(c) : '#ffd166';
      g.fillStyle = c.tier >= 6 ? '#ffd166' : col;
      g.beginPath(); g.arc(c.x * w, c.y * h, c.capital ? 3 : 2.2, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.stroke();
    }
    for (const p of model.pips) {
      g.fillStyle = p.threat ? '#ff3b5c' : (opts.pipColor ? opts.pipColor(p) : '#63eaff');
      const r = p.threat ? 3.2 : p.flagship ? 2.6 : 1.8;
      g.beginPath(); g.arc(p.x * w, p.y * h, r, 0, 7); g.fill();
    }
    for (const a of model.arcs || []) {
      /* dotted expedition arc, bowed toward the void */
      const mx = (a.from.x + a.to.x) / 2 * w, my = Math.min(a.from.y, a.to.y) * h - h * .08;
      g.save(); g.strokeStyle = 'rgba(99,234,255,.85)'; g.lineWidth = 1.6;
      g.setLineDash([3, 3]); g.beginPath();
      g.moveTo(a.from.x * w, a.from.y * h);
      g.quadraticCurveTo(mx, my, a.to.x * w, a.to.y * h); g.stroke();
      g.setLineDash([]); g.fillStyle = '#eafaff';
      g.beginPath(); g.arc(a.cur.x * w, a.cur.y * h, 2.6, 0, 7); g.fill();
      g.strokeStyle = a.supply < 35 ? '#ff647f' : '#63eaff';
      g.beginPath(); g.arc(a.to.x * w, a.to.y * h, 3.4, 0, 7); g.stroke();
      g.restore();
    }
    if (opts.labels) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const gal of model.galaxies) {
        g.font = `800 ${Math.max(8, h * .055)}px sans-serif`;
        g.fillStyle = gal.discovered ? `hsl(${gal.hue},90%,84%)` : 'rgba(185,212,232,.7)';
        g.fillText(gal.discovered ? String(gal.name).toUpperCase() : 'UNRESOLVED SIGNAL',
          gal.centre.x * w, Math.max(8, gal.centre.y * h - h * .16));
      }
    }
    if (opts.viewport) {
      const v = opts.viewport;
      g.strokeStyle = 'rgba(234,250,255,.95)'; g.lineWidth = 1.6;
      g.strokeRect(v.x * w, v.y * h, v.w * w, v.h * h);
      g.strokeStyle = 'rgba(99,234,255,.45)'; g.lineWidth = 3.4;
      g.strokeRect(v.x * w, v.y * h, v.w * w, v.h * h);
    }
    if (opts.cursor) {
      const cx = opts.cursor.x * w, cy = opts.cursor.y * h, r = Math.max(7, h * .07);
      g.strokeStyle = '#ffd166'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
      g.beginPath();
      g.moveTo(cx - r * 1.5, cy); g.lineTo(cx - r * .5, cy);
      g.moveTo(cx + r * .5, cy); g.lineTo(cx + r * 1.5, cy);
      g.moveTo(cx, cy - r * 1.5); g.lineTo(cx, cy - r * .5);
      g.moveTo(cx, cy + r * .5); g.lineTo(cx, cy + r * 1.5);
      g.stroke();
    }
    g.restore();
    return true;
  }


  /* 12.35.0 Phase 7 crossing arcs on the main map (TV + phone share
     this): dotted bowed arc origin -> destination, ship pip at current
     progress, supply-coloured destination ring. project(q,r) -> {x,y}
     in the caller's map space; size = hex px for line/dot scaling. */
  function crossingArcPoints(crossing) {
    if (!crossing || !crossing.origin || !crossing.dest) return null;
    return { from: crossing.origin, cur: crossing.current || crossing.origin,
      to: crossing.dest, progress: crossing.progress || 0,
      supply: crossing.supply == null ? 100 : crossing.supply,
      toGal: crossing.toGal };
  }
  function drawCrossingArcs(g, crossings, project, size, time, reduced) {
    let drawn = 0;
    for (const c of crossings || []) {
      if (c.status !== 'crossing') continue;
      const a = crossingArcPoints(c); if (!a) continue;
      const p0 = project(a.from.q, a.from.r), p1 = project(a.to.q, a.to.r),
        pc = project(a.cur.q, a.cur.r);
      if (!p0 || !p1 || !pc) continue;
      const mx = (p0.x + p1.x) / 2, my = Math.min(p0.y, p1.y) - Math.abs(p1.x - p0.x) * .12;
      g.save();
      g.strokeStyle = 'rgba(99,234,255,.75)';
      g.lineWidth = Math.max(1.6, size * .07);
      g.setLineDash([size * .22, size * .16]);
      if (!reduced && time != null) g.lineDashOffset = -time * size * .5;
      g.beginPath(); g.moveTo(p0.x, p0.y);
      g.quadraticCurveTo(mx, my, p1.x, p1.y); g.stroke();
      g.setLineDash([]);
      /* destination ring: supply state readable from the couch */
      g.strokeStyle = a.supply < 35 ? '#ff647f' : a.supply < 65 ? '#ffd166' : '#63eaff';
      g.lineWidth = Math.max(1.6, size * .06);
      g.beginPath(); g.arc(p1.x, p1.y, size * .55, 0, 7); g.stroke();
      /* expedition pip + wake */
      g.fillStyle = '#eafaff';
      g.beginPath(); g.arc(pc.x, pc.y, Math.max(2.4, size * .16), 0, 7); g.fill();
      g.strokeStyle = 'rgba(234,250,255,.5)';
      g.beginPath(); g.arc(pc.x, pc.y, size * .34, 0, 7); g.stroke();
      g.restore(); drawn++;
    }
    return drawn;
  }

  /* 12.36.1 phone scale (Karl: "map is not big enough on the phone
     app, the new ships sprites are huge"). Phone-only sizing; TV couch
     sizes unchanged. Default hex fills the phone width with ~4.3 hex
     columns; ship model radius is 0.40x hex (before per-class scale),
     down from 0.63x, so a destroyer spans ~46% of hex width, not 73%. */
  const PHONE_MAX_HEX = 96;
  function phoneDefaultHexSize(cw, ch) {
    const w = Number(cw) || 412, h = Number(ch) || 915;
    return clamp(Math.min(w / (Math.sqrt(3) * 4.3), h / 9), 34, 58);
  }
  function phoneUnitRadius(hexSize) { return (Number(hexSize) || 0) * .40; }

  const api = {
    hash, PALETTE, FC, GLYPH, PCOL_STD, PCOL_CB, PCOL_3D,
    KCOL, PLANET_3D, TILE_FILL, TILE_3D, BUILDING, SHIPS, QUALITY,
    withHexAlpha, rgb, shade, clamp, hexPath,
    hexLineAlpha, galaxyTint, nebulaPuffs, ridgeRocks, systemDepth,
    borderBreath, driftOffset, fogAlpha, voidStar, blackHoleArt,
    hazardArt, territoryWash,
    DISTRICT_KIND, DISTRICT_GLYPH, districtArt, TIER_NAMES, cityTierArt,
    hexDist, sprawlCells, cityLights, trafficSpecks, cityBanner,
    drawDistrict, drawCityCore,
    HULL, PIP, UNIT_ART, GRAMMAR, unitArt, drawUnitSilhouette,
    createUnitAtlas, unitLod, drawUnitPip, drawUnit, unitBanner, drawUnitBanner,
    MINIMAP, minimapPoint, minimapHexAt, minimapModel, minimapSig,
    bakeMinimap, minimapViewport, drawMinimap,
    crossingArcPoints, drawCrossingArcs,
    PHONE_MAX_HEX, phoneDefaultHexSize, phoneUnitRadius
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SFArt = api;
})();

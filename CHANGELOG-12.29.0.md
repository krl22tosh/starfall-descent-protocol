# STARFALL 12.29.0 — Civ VII Phase 1: Renderer Foundation

Karl (2026-12-24 evening): "Start Civ VII Phase 1 — renderer foundation."
Per the visual plan (§4 budgets, §5 3D verdict, Phase 1 scope). Karl
merges and TV-tests before Phase 2 starts.

## Shared art module (`public/art.js`)

- One home for palette, seeded `hash(q,r)`, faction/player colours
  (standard + Okabe–Ito), planet/terrain/building colour tables, ship
  path tables, `hexPath`, and the §4 quality-budget table.
- `tv.js` adopts it first; `play.js` takes the palette tables now, full
  phone art parity is Phase 5. Script order: art loads before every
  renderer on index/browsertv/play.

## DETAIL: DIORAMA / FLAT (3D overlay reconciled, plan §5 fallback)

- The overlay survives only as **DETAIL: DIORAMA on Shield-class
  hardware at HIGH quality** (Karl asked to use the Shield GPU).
  Projector/lean and browser default **DETAIL: FLAT** (crisp 2D), and
  the gate keeps the overlay off there even if diorama was stored.
- Stored `3d`/`2d` choices migrate to `diorama`/`flat`
  (`starfallDetailMode`, legacy key kept in sync); stored choice wins.
- **Mesh rebuilds on state change only** — never per frame. Camera
  drift/zoom rides a `uScale`/`uShift` shader uniform over the cached
  mesh; a zoom jump past the stretch band rebuilds once.
- Duplicate labels canvas retired (tv.js label manager owns labels):
  frame composites **≤ 3 fullscreen layers** (backdrop + stage +
  overlay), 1–2 on lean/LOW.
- Mesh diet: empty-void/unseen prisms culled, zoom LOD (flat hex tops +
  raised discs at galaxy zoom, full spheres/rings at action zoom),
  colour-parse cache. Headless probe (this VM, full 120×72 galaxy,
  realistic terrain): home zoom ~38k verts, ~100 ms rebuild once per
  state emit, ~0.003 ms per drift frame. Shield CPU is faster; Karl's
  fps readout is the real gate.
- Bug found: `tv.js` passed `document.body` where `init()` expected an
  element id, so the overlay silently never initialised on the TV page.
  `init()` now accepts element or id — diorama will actually appear on
  the Shield for the first time.

## Quality budgets + instrumentation (plan §4)

- Quality table (glow/particles/throttle/DPR/labels) lives in art.js;
  particle ceiling is now hard (burst trims to cap: 140/320/700).
- Display panel readout: profile · graphics · fps · **DPR · LAYERS ·
  DETAIL** · palette · text · view.
- Adaptive quality stepping below HIGH sheds the overlay first;
  projector lean profile unchanged (MEDIUM/FLAT, gated layers).

## Validation

- New `test/12-29-0-civ7-phase1-renderer.test.js` (7 tests): art
  module, DETAIL defaults/migration, Shield+HIGH rebuild-on-change
  (60 drift frames = 0 rebuilds), lean/browser gate, toggle
  persistence, wiring, versions.
- Full suite + boot routes in the PR body.

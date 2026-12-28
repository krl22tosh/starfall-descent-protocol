# STARFALL 12.34.0 — Civ VII Phase 6: HUD & Minimap

Phase 6 of the Civ VII visual plan (§4 budgets / §6 LOD / §8 HUD),
stacked on Phase 5 (12.33.0 silhouettes & banners). Karl merges;
Phase 7 (the New World) stacks on this head. Karl tests phases 3–7
together on projector + Shield + phone after the stack lands.

## What changed

- **Slim top bar** (≤6% of screen height): cycle, captain chips
  (score/ready), era, **galaxy name + altitude indicator**
  (UNIVERSE / GALAXY / ACTION VIEW, diffed DOM writes), compact
  resources, doom/threat edge bar. Translucent, galaxy is the hero.
- **Edge rails**: left icon rail (VIEW / DECK / DISPLAY / JOIN /
  LEGEND), labels on focus/hover only, D-pad focusable with a gold
  focus ring. Display panel (DETAIL DIORAMA/FLAT, profile, graphics,
  fps, DPR, layer count, palette, text, view) opens from the rail —
  now also on `/browsertv`, which previously had no display controls.
- **Legacy side column removed, not CSS-hidden**: `<aside id="side">`
  and all its cards (campaign, research, factions, cosmos, crew,
  command loop, transmissions) are gone from both TV pages, from
  `tv.js`, and from the CSS. That information lives in the top bar,
  captain chips, the 10-page view deck (rail DECK / arrow keys),
  narration/ticker, and on phones. Cosmos telemetry now fetches
  lazily only when the LIVING COSMOS deck page is shown.
- **Minimap** (shared `public/art.js` model, TV + phone identical):
  galaxy continent silhouettes from the baked 40×24 server masks,
  territory wash aggregated to mask cells, capital stars, flagship/
  threat pips, camera viewport rectangle. Undiscovered galaxies are
  fogged **unresolved-signal smudges** — no silhouette, no name.
  Static picture baked once per state signature into one reused
  480×288 canvas; redraw only on state/camera change (one blit +
  viewport + pips, no shadowBlur).
- **Bottom-right cluster**: minimap above the ready/END TURN state
  ("END TURN · WAITING: …" / "ALL CAPTAINS READY ✓") on TV; on
  phone the minimap sits bottom-right of the map, thumb-reachable
  above the END TURN bar, advisor command deck untouched.
- **D-pad navigable TV**: focus the minimap (real `<button>`),
  arrows aim a gold cursor, OK/Enter jumps the camera (6 s hold,
  then the director resumes). Tap/click jumps directly. View-deck
  arrow cycling yields while the minimap/rail has focus.
- **Broadcast chrome pass**: capture frame = galaxy + slim HUD +
  narration/ticker + minimap/ready cluster + LIVE bug. No rails,
  display panel, sound pill, QR cards, legend, council, view deck,
  or fullscreen button; minimap cluster non-interactive. No-state
  still shows the standby slate, never a blank channel. Narration
  dims the ticker while typing — one lower-third at a time.
- **Phone minimap + universe gesture**: tap minimap = camera jump
  (from universe altitude it lands at galaxy zoom), long-press =
  universe view, pinch/wheel/zoom-out past galaxy zoom reaches
  universe altitude, where the phone draws baked silhouettes +
  labels full-bleed instead of 8,640 hexes (stale 3D overlay hidden).
- **QR join**: full card in the lobby overlay, shrinks to a corner
  chip once the first captain joins, gone when full; rail JOIN
  re-opens it any time. Sound pill moved clear of the minimap
  cluster; surge overlay, narration/subtitles, council, recap
  unchanged.

## Performance (§4 budgets)

- HUD DOM writes are **diffed** (`setText`/`setHTML` write only on
  change; exactly one `innerHTML` write site left in `tv.js`) and
  **throttled/coalesced** to one pass per 120 ms, cycle changes
  immediate. Surge overlay (150 ms interval) is diffed too.
- Minimap: baked masks reused, redraw gated on a state/camera key —
  zero per-frame minimap work when the camera is still.
- Fullscreen layers unchanged at ≤3 (backdrop + stage + optional
  diorama overlay); minimap is a small corner canvas, not a layer.
- No server/state changes; no payload growth.

## Validation

- New `test/12-34-0-civ7-phase6-hud-minimap.test.js` (10 tests):
  minimap model (continents, fogged smudges, territory, pips,
  hex round-trip, viewport clamp), bake/sig/redraw cost, slim bar +
  rails + side-column removal on both TV pages, diffed/throttled
  HUD (harness: identical emits don't churn chips), D-pad
  focus/aim/jump through the real `tv.js` harness, broadcast chrome
  + standby, phone minimap/universe gesture, kept-accessible
  surfaces, harness frames at 1280×720, version tracking.
- Older structural assertions updated where Phase 6 intentionally
  removed the thing they asserted (loop card, cosmos card, `#side`
  CSS, `sideVisible`).
- Full suite + boot-route checks recorded in the PR body.

Version 12.34.0 / versionCode 12340 across server and both apps.

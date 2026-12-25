# STARFALL 12.33.0 — Civ VII Phase 5: Unit Silhouettes & Banners

Karl: *"a lot of the unit sprites are very similar to each other and
shouldn't be."* Phase 5 of the Civ VII visual plan (§4 budgets / §6 LOD /
§8 art), stacked on Phase 4 (12.32.0 cities sprawl). Karl merges; Phase 6
(HUD & minimap) stacks on this head.

## What changed

- **Silhouette audit → path table for the whole existing roster**
  (shared `public/art.js`): all 34 ship designs, 40 ground units, 9
  captain flagship classes and 7 enemy/faction/monster types — 90 units,
  every hull outline unique, 20+ shape families. Role by shape alone:
  scout slim needle with sensor prongs, settler/colony bulky ark with
  habitat domes, frigate compact dart, destroyer/cruiser angular hull
  with turrets and armoured spine, carrier flat deck slab with hangar
  mouth, dreadnought/battleship massive layered hull with broadside
  batteries, constructor boxy industrial frame with crane arms and
  hazard stripes, support cross, stealth blade, psion/EW rings and
  dishes, infantry chevrons, mech biped block, artillery long barrel,
  drone swarm dots, shock-troop claws, interceptor wings, hero star.
- **Faction silhouette grammar**: Choir organic curves/spines,
  Syndicate sharp asymmetric blades + red running lights, Helix clean
  rings/arcs, refugees civilian ark — owner reads before colour does.
  Monsters fully organic (eye, spines, tentacles; Leviathan biggest
  thing on screen), raiders jagged with patched plating.
- **Sprite atlas bake** (`createUnitAtlas`): sprites baked per
  class × owner-colour at load / quality / palette change only
  (cell 96 LOW / 128 MEDIUM / 160 HIGH, LRU-capped, glow baked in,
  LOW bakes without glow). Per-frame unit cost is `drawImage` +
  banner — no path construction, no per-unit `shadowBlur` live.
- **Banner system**: owner-colour pennant above the model with role
  glyph, HP tick-segmented into the pennant edge, shield strip,
  status pips (fortified / cloaked / stunned / standing order /
  ready ✓ / cargo / nemesis), flagship gold star. Pennant shape is
  shape-coded — player swallowtail, hostile jagged, neutral square,
  flagship star fin — so it reads in the colour-blind palette too.
  Banner priority (Leviathan 10 → flagship 8 → threat/settler 6)
  feeds the TV label manager. Replaces the old floating HP bars.
- **Minimum couch size + LOD pips**: models never below ~14 device px
  across at galaxy/action zoom; below 8px hexes a shape-coded pip
  stands in (scout small needle, settler round, dreadnought big,
  raider jagged, monster organic) and only flagship/threat banners
  survive — including on the universe view.
- **Phone parity**: `play.js drawShipModel` is now the exact shared
  art (parallel phone hull table deleted, Leviathan included), same
  atlas + banner language; atlas clears on palette/FX change.
- **Colour-blind support**: Okabe–Ito palette swaps atlas keys on TV
  and phone; silhouette, pip shape, pennant shape, glyph and HP ticks
  carry identity without colour.

## Perf (§4 budgets)

Per-frame = `drawImage` + banner; atlas bake at load/quality/palette
change only; no new fullscreen layer (≤3 readout intact); LOW single
bake + 96px atlas cells + no baked glow (lean projector), Shield HIGH
160px cells; DETAIL DIORAMA/FLAT and reduced motion intact (flame and
tentacle wobble park). 100-fleet stress state (full roster mix) in the
headless TV harness: renders with atlas blits + banner glyphs, LOW /
reduced-motion / colour-blind / universe variants included (recording
ctx timings in the test, not device fps — couch feel is Karl's gate).

## Validation

- New Phase 5 tests: 10/10 (roster coverage + unique hulls, role-by-
  shape metrics, faction grammar, atlas bake-once, banner system,
  min couch size + LOD pips, colour-blind, phone parity, 100-fleet
  stress, versions).
- Full suite, boot routes and parse checks: see PR body for exact
  counts (known flakes: 12.14 autoplay parallel, 12.16.1 label-overlap
  pre-existing since Phase 3).

Version 12.33.0 / versionCode 12330 across server and both apps;
merging rebuilds the Android / Android TV APK artifacts.

## Karl couch checklist

Projector + Shield + phone, silhouette quiz at galaxy zoom with the
colour-blind palette on: scout vs settler vs frigate vs dreadnought vs
carrier vs raider vs Choir drone vs Leviathan identifiable by shape;
banner glyph/HP/status readable; flagship findable instantly; fps /
layer readout sane in a big battle; phone map matches TV shapes.

# STARFALL 12.31.0 — Civ VII Phase 3: Terrain Diorama

The galaxy stops reading as a board of tiles and starts reading as terrain:
nebula weather bleeding across hexes, asteroid mountain ridges, star
systems with depth, and territory borders that softly breathe. Visual
plan §4 budgets / §6 LOD / §8 art; Phase 2 universe view unchanged.

## Terrain art (shared `public/art.js` helpers, baked by `public/tv.js`)
- **Hex-line fade by zoom**: faint chart lines at universe/galaxy
  altitude, gone at action altitude where terrain feels continuous.
- **Nebula clusters bleed across hexes** (no per-hex clip), tinted by
  their galaxy's hue, with a slow ±3–4px drift (20–40s period) done as a
  baked-layer offset — never a re-render.
- **Asteroid ridge belts**: shaded rocks along a spine toward belt
  neighbours, drop-shadow band down-right, rim light on the lit side —
  belts read as mountain ranges channelling movement.
- **System depth**: elliptical orbit rings (behind + front arc), planet
  size scaled by system richness, drop shadow, and 1–2 live orbiting
  moons/planets with slight parallax against the terrain during camera
  drift.
- **Deep-void treatment**: near-black, sparse seeded cold stars, no hex
  strokes; rim shoals lift slightly so crossings can stage.
- **Black holes / hazards**: baked accretion disc + lensing ring + black
  core (live rotation at action zoom, reduced-motion safe); hazards get a
  tinted storm band under their symbol. Danger reads by shape.
- **Territory soft glowing breathing border**: ~22% wash with feathered
  inner step (capital brighter), two-pass border (soft baked glow + bright
  core, rounded joins, contested edges clash-tinted) baked into its own
  layer; breathing is draw-time alpha only (~4s, ±15%).
- **Fog edge softening**: unseen hexes beside seen space feather in with
  a radial falloff instead of a hard board edge.
- **Backdrop tint per galaxy hue**: `spacefx.js` shader/canvas backdrop
  follows the home galaxy's hue. Galaxy colour stays in terrain/backdrop;
  player colours remain reserved for ownership.

## Performance (plan §4)
- Layered bakes — terrain / nebula / border, labels live via the label
  manager — are pooled offscreen canvases blitted into the stage: **no new
  fullscreen DOM layer** (backdrop + stage + optional diorama overlay
  ≤ 3, readout unchanged). Canvas objects are reused, never allocated per
  rebuild.
- Breathing and drift are layer alpha/offset only; `shadowBlur` exists
  only inside bakes; view-rebuild throttles, particle caps, and DPR
  budgets unchanged.
- **LOW quality** (projector floor fallback) folds nebula + border into
  the single terrain bake: one blit, no drift, no breathing, one moon.
  MEDIUM (lean projector) and HIGH (Shield) get the layered diorama.
  DETAIL DIORAMA/FLAT gate from Phase 1 unchanged.
- Reduced-motion preference kills drift, breathing, moon orbit, and
  black-hole disc rotation.

## Not yet
City sprawl (Phase 4), unit silhouettes/banners (Phase 5), HUD/minimap
(Phase 6), New World crossing/factions/monsters (Phase 7).

Version 12.31.0 / versionCode 12310 across server and both apps; merging
triggers fresh GitHub-compiled APK artifacts.

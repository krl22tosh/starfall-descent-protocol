# STARFALL 12.32.0 — Civ VII Phase 4: Cities Sprawl

Cities finally look like places that grow: a tier-1 orbital station
becomes a dome cluster, then a skyline with an orbital ring segment,
then sprawl filling its territory, a megalopolis with secondary rings
and a beacon spire, and finally Planetopia — a glowing jewel readable
even from universe view. Visual plan §4 budgets / §6 LOD / §8 art;
Phase 3 terrain diorama unchanged. Stacked on Phase 3 (PR #40) —
merge order: Phase 3 first, then this.

## City art (shared `public/art.js`, TV + phone identical)
- **Tier 1–6 cores** (`drawCityCore`): station ring + docking lights →
  dome cluster → skyline + ring segment → full orbital ring + light
  field → secondary rings + beacon spire → Planetopia ring system.
  Skyline towers are coloured by the city's real buildings; sprawl
  extent = f(tier, pop, buildings), deterministic seeded (no flicker).
- **District silhouettes per building type** (`drawDistrict`): lab/
  academy/data-center spires, foundry/refinery stacks, farm/biosphere/
  housing domes, shipyard/market gantries, defense turrets, shield
  domes, precursor archive steps, civic twin towers, orbital rings —
  role readable by shape alone, every `BUILD` id covered.
- **Sprawl from real `buildingSites`**: district hexes draw their exact
  building; seeded habitat/light filler spreads to neighbouring hexes
  as tier rises (alpha falls with distance, never claims a district),
  with light lanes from core to district sites. Fog-gated per cell.
- **City light fields + traffic**: static field baked; live twinkle
  subset + orbital traffic specks quality-gated (LOW 6 lights/no
  traffic, MEDIUM 14/3 lean projector, HIGH 26/6 Shield).
- **City banners**: name + tier pips + production (`⚙62%` while
  building, else net output `⬢+20`) through the TV label manager
  (capital priority above colony); HP bar only when damaged or at
  action zoom, queue bar only while building — less clutter.
- **Universe view**: tier ≥4 cities are glowing nodes, Planetopia a
  gold jewel, identifiable at universe altitude.

## Phone parity (city planner)
- `drawSettlement` now uses the exact shared `drawCityCore`; district
  tiles use the same silhouettes; map shows sprawl filler, light field,
  traffic and the same banner text as TV.
- **Planner preview canvas** in the city planner sheet: core + real
  district sites + sprawl filler + banner, drawn with TV art.
- **Placement ghost**: valid hexes preview the exact district silhouette
  that will stand there (also fixes the placement preview referencing
  an undefined `mode`, which would have thrown in placement mode).

## Performance (plan §4)
- Static districts/sprawl/light field are **baked** into the existing
  terrain bake; live per-frame city cost is twinkle + traffic only,
  quality-gated. No new fullscreen layer (≤3, readout unchanged),
  `shadowBlur` baked/gated, canvas pooling and throttles unchanged.
- 20-city late-game state (tiers 1–6, real district tiles) measured
  headless in the TV harness; LOW folds into the single bake as before.
- Reduced motion: rings/traffic parked, twinkle steady, no bursts.
  DETAIL DIORAMA/FLAT, lean projector vs Shield HIGH profiles intact.

## Not yet
Unit silhouettes/banners (Phase 5), HUD/minimap (Phase 6), New World
crossing/factions/monsters (Phase 7).

Version 12.32.0 / versionCode 12320 across server and both apps; merging
triggers fresh GitHub-compiled APK artifacts.

# STARFALL 12.30.0 — Civ VII Phase 2: Galaxies as Continents

Karl's map structure: the universe is the world map, galaxies are
continents, the deep void between them is ocean.

## Universe generation
- New campaigns default to a 3-galaxy universe on the same 120x72 grid:
  a home galaxy filling the western/central frame plus two smaller distant
  galaxies east across a deep-void lane (8+ hexes at its narrowest).
- Each galaxy has a distinct silhouette shape (spiral/ring/elliptical/
  clustered/filament/irregular, no repeats), dominant hue, name, and
  terrain character (balanced / nebula-drowned / asteroid-riddled).
- Tiles carry `gal` (galaxy id, -1 = deep void), `deepVoid`, `rim`, and
  `shoal` (rim shallows with sparse nebula/asteroid reefs). No systems,
  anomalies, or territory in the deep void.
- All captains, rival factions, the beacon, and mysteries start on the
  home continent. Distant galaxies are system-seeded with one dormant
  stronghold each — no territory, contact, or AI until Phase 7 landfall.
- Map option `multiGalaxy` (GM galaxy builder checkbox, default ON);
  off = legacy single-galaxy board. Pre-12.30 saves load as single-galaxy
  and are never re-carved.

## Fog + payload
- Public state adds `universeMap` metadata: home silhouette mask in full;
  undiscovered distant galaxies ship only centre/radius/hue as an
  UNRESOLVED GALACTIC SIGNAL smudge. Exploring a distant hex unlocks its
  name + silhouette — never per-tile detail beyond explored hexes.

## TV / phone
- Resting TV view frames the home continent; VIEW cycles AUTO FRAME (HOME)
  -> UNIVERSE -> FULL MAP. Universe altitude renders pre-baked galaxy
  silhouettes, territory washes, capital stars, flagship/threat pips, and
  galaxy labels — one drawImage per frame, far cheaper than galaxy view.
- Deep void renders near-black with sparse stars and no hex grid;
  unexplored home continent silhouette stays readable; galaxy hue tints
  its continent on TV and phone. Phone map gets a universe chip
  (home galaxy + unresolved signals across the void).
- LOD rule shared in `public/shared.js` (`lodFor`): <8px universe,
  8-18px galaxy, >18px action.

## Not yet (Phase 7)
Void-crossing tech gates, expeditions, and per-galaxy factions/raiders/
monsters. Distant galaxies are dormant scenery with seeded systems.

Version 12.30.0 / versionCode 12300 across server and both apps; merging
triggers fresh GitHub-compiled APK artifacts.

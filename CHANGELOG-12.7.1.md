# STARFALL 12.7.1 — Living Cosmos Visual Command Experience

## Player and mobile command console
- Added a dedicated Living Cosmos command screen to the Intel tab.
- Added a stellar atlas with life-cycle visual states and star stability telemetry.
- Added a Leviathan contact board that distinguishes confirmed contacts from unconfirmed signals and does not presume hostility.
- Added an illustrated Umbral gateway panel with research and construction actions.
- Added Devouring and Radiance influence meters and study actions.
- Added campaign act/convergence progress, crew relationship cards and companion choices, and a persistent Galactic Chronicle timeline.
- Added the galactic resource spectrum and responsive layouts for phone and desktop.

## TV / NVIDIA Shield bridge
- Added compact Living Cosmos telemetry to both `/tv` and `/browsertv` displays.
- TV telemetry includes stellar records, Leviathan signals, cosmic-force levels and Umbral stability/unlock state.
- TV data is read-only; all game-changing actions remain on authenticated player controls.

## Compatibility
- Preserves the existing turn-based map and command flow.
- Reuses the 12.7 `/api/universe` read model and authenticated `universe:action` socket handler.
- No save reset or data migration required.

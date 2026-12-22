# STARFALL 12.9.2 — Pathfinder, Intel and city placement repair

- Unified automatic exploration under `Expansion.tick`; the turn resolver no longer moves an auto-explorer a second time.
- Map-dock AUTO EXPLORE orders are automatically registered in the persistent Galactic Intel explorer network.
- Galactic Intel now lists operational Pathfinders, Scouts, Explorers and Survey Vessels with direct Select & Auto Explore / Stop controls.
- Explorer movement emits camera-follow events for browser and TV clients; special discoveries still pause the explorer immediately for player review.
- City building placement highlights only green hexes that satisfy the selected building's actual terrain, resource, edge, orbital and occupancy rules.
- Ship construction remains a city production queue; mobile ships cannot place city buildings. Settler Convoys remain the units that found settlements.

## Validation

Targeted explorer, city-placement and flagship regression tests are recorded in `BUILD-RESULTS-12.9.2.txt`. Full test suite status is reported separately; no APK binaries are rebuilt by this source release.

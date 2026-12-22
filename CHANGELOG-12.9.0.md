# STARFALL 12.9.0 — Flagships, discovery stops and event-aware command camera

- Existing uncolonized and colonized saves are migrated in place: an opening Frigate is converted to the Captain Ship and a Commander Ship is added without resetting colonies, exploration or campaign progress.
- Every player expedition now begins with three distinct assets: a Captain Ship, a Commander Ship and a Settler Convoy. Captain Ship carries two ground units; Commander Ship carries four. Both have commander progression, early-campaign protection and independent upgrade tracks for engines, shields, hull, hangar and sensors.
- Captain Ship is faster than Commander Ship. Dedicated Frontier Explorers retain the faster movement profile. Commander Ship also provides a nearby fleet command damage bonus.
- Auto-Explorer immediately pauses when it discovers an undiscovered special tile, clears its standing order, records the discovery and emits a high-priority camera event. The player can review the discovery and assign exploration again.
- Strategic camera cues follow hostile movement inside player-owned territory, attacks on player ships and special discoveries, including while another player is resolving a turn.
- Combat reports identify attacker, weapon, target, shield loss, hull loss, remaining shield/hull, critical hits and a data-driven retreat recommendation. Missed attacks are also reported with zero damage so incoming fire is never silent.
- Fleet tracker exposes the five flagship upgrade categories.

## Validation

Targeted regression tests cover starting fleets, flagship cargo upgrades, special-tile auto-explorer stops, damage breakdowns and event-camera/combat-report UI. Full-suite and device verification are recorded in BUILD-RESULTS-12.9.0.txt.

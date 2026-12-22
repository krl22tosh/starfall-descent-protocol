# STARFALL 12.15.0 — Command, Settlement & City Presentation Overhaul

## Game Master
- Added temporary kick endpoint with reconnect restriction and preserved civilization state.
- Added reconnect/unban control endpoint.
- Added a player roster with Kick and Delete actions to `/gm`.
- Added a destructive empty-galaxy wipe endpoint with timestamped campaign backup and a double-confirmation GM control.

## Settlement
- Reduced the absolute settlement restriction: worlds marked unsuitable can now be founded when Planetary Terraforming is researched; the error now explains the requirement.
- Selecting a Settler Convoy now highlights nearby unoccupied, unclaimed, immediately viable star systems, prioritizing the closest options.
- The founding action is labelled FOUND SETTLEMENT rather than implying a separate city/colony choice. The engine automatically makes the first settlement the capital and subsequent settlements colonies.

## Map and buildings
- Reworked city-building map markers into more legible, building-category silhouettes with raised platforms, facade/floor details, defensive turret treatment and level indicators.
- Improved settlement skyline density and window details to communicate city growth.
- Added TV-oriented label contrast, truncation and collision-layer styling hooks.
- Existing green placement-hex workflow remains in place; placement is still validated by the authoritative server.

## Compatibility
- Android and Android TV source, Gradle files, resources and APKs were not modified. The server/browser release is additive and retains existing socket action contracts.
- Existing campaign saves remain readable. Wipe is an explicit destructive operation and creates a backup first.

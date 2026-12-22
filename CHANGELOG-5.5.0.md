# STARFALL 5.5.0 — Home Assistant Command Bridge

## Home Assistant integration
- Added `custom_components/starfall`, a configurable local custom integration with a three-second state coordinator.
- Automatically registers a STARFALL Command dashboard in the Home Assistant sidebar for administrators.
- Dashboard displays live campaign status, player statistics, fleet/colony/hostile counts, and a complete galaxy map (including unexplored tiles).
- Added GM controls for end turn, pause/resume, airdrop, restart same map, new galaxy, Quick Play, Standard campaign, end game, difficulty, Signal timing, turn timer, traitor mode, surge events, Leviathan awakening, hostile spawning, objective editing and scene broadcasts.
- Added player roster management with deletion confirmation.
- Added `sensor.starfall_game`, `starfall.gm_action`, `starfall.delete_player`, and `starfall.refresh`.
- Added an authenticated WebSocket map feed so the 2,160-tile map is not stored as a large Recorder sensor attribute.

## Authenticated server admin API
- Added bearer-token protected `/api/admin/state`, `/api/admin/action`, and `/api/admin/players/:id` endpoints.
- A 256-bit administrator token is generated on first startup and persisted at `data/admin-token.txt`, unless `STARFALL_ADMIN_TOKEN` is supplied.
- Player deletion removes player fleets, beacons, convoys, expeditions, trade links, diplomacy, accusations and traitor assignment; colonies become unclaimed.
- Admin state includes the full map while keeping player authentication tokens private.

## Android apps
- Updated Android and Android TV source metadata to version 5.5.0 / versionCode 550.
- APK compilation was attempted for both variants but could not complete in this environment: the Android Gradle wrapper distribution and Android SDK are not installed, and external DNS/network access is unavailable. No stale APK was relabeled as 5.5.0.

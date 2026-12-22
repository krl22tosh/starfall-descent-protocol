# STARFALL 7.2.0 — Fleet Identity & Recovery Tracking

## Fleet identity
- Every captain flagship now receives a dedicated hull design based on its class, separate from the produced ship of the same broad role. Existing campaigns receive the correct visual identity automatically at public-state generation; no save migration or reset is required.
- Every produced starship retains its own hull silhouette. Added a separate gunship profile and distinct ground-unit silhouettes for scout, explorer, ranger, marine, hero, engineer, defense engineer, beacon tender, and terraformer units.

## Fleet tracking and map navigation
- Added a persistent Fleet Tracker to EMPIRE → CITIES & MILITARY. It lists every owned unit, including disabled units, with hull state and exact hex coordinates.
- LOCATE & SELECT switches to BRIDGE, selects the unit, and centers the map on its current coordinates.
- Changing the active unit now recenters the map automatically, fixing the case where a unit was selected successfully but remained outside the current map viewport.
- The center-map control always recenters on the active unit.
- Main navigation now exposes pressed/hidden states and supports Enter/Space activation for keyboard and assistive input.

## Compatibility
- Preserves 7.0.0 turn-based pacing, existing campaign data, multiplayer protocol, and Home Assistant API.
- No campaign reset required. Preserve `/app/data`, including `campaign.json` and `admin-token.txt`.
- Android source metadata updated to 7.2.0 / versionCode 720. No APKs compiled.

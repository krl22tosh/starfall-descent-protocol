# STARFALL 12.8.3 — Settler Convoy Founding Fix

## Fixed
- City founding now explicitly resolves the selected Settler Convoy by its unit ID instead of relying on the player's potentially stale active-unit selection.
- The founding action validates the convoy's own action points, tile, occupancy and territorial permissions.
- Successful founding creates the city at the convoy's exact location, removes the convoy from authoritative fleet state, and returns selection to the surviving flagship (or another surviving owned unit if the flagship is unavailable).
- The player action is labelled **FOUND CITY** and explicitly tells the player the convoy is consumed and disappears.
- Added regression coverage for stale flagship selection, successful city creation, convoy removal and safe rejection when no convoy is selected.

## Upgrade safety
- Existing campaign saves and `.env` are not included in this release. Back them up and preserve them when replacing the application files.
- This package has not been installed on a live server or physically tested on Shield/Android devices.

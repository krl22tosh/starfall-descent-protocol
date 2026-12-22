# STARFALL 12.8.0 — Code audit, movement repair, interface collision fixes and galaxy scenarios

## Movement and unit commands
- Move actions now accept an explicit owned `unitId` (or `id`) and validate the commanded unit rather than relying only on a potentially stale active-unit pointer.
- The selected unit becomes the active unit after a successful move.
- Player map movement, long-course legs, map inspector actions and advance orders now include the selected unit ID.
- Added regression coverage for the Settler Convoy under stale selection and for every production unit design.

## Galaxy scenario library
- Expanded the pre-made scenario catalog to 41 named scenarios.
- Every scenario has a unique canonical seed, a written description and one of six galaxy geometries.
- Selecting a scenario now applies its intended geometry instead of silently defaulting every map to a spiral.
- GM scenario picker now displays searchable cards with descriptions, rival counts, hazard profile, interstellar gap, shape and canonical seed.

## Home Assistant
- Bumped the custom integration to 1.8.0.
- Removed the obsolete RTS-speed action from the service selector.
- Added `starfall.new_galaxy` to launch a named canonical scenario, optionally with a seed override or randomized contents.
- The game sensor exposes turn-based status, current galaxy metadata and the complete scenario catalog.
- Scenario catalog polling is optional so an unavailable options endpoint does not take down the main game sensor.
- Updated integration documentation.

## Readability and layout
- Reserved separate TV display lanes for the join panel, app panel, council card, telemetry sidebar and bottom narration/ticker.
- Increased Living Cosmos telemetry font sizes for TV-distance readability.
- Added browser-TV fullscreen control clearance and safe responsive spacing.
- Added mobile/browser map legend and unit-command dock collision guards, improved focus outlines and scroll-safe panels.

## Validation
- See `BUILD-RESULTS-12.8.0.txt` for the exact automated checks performed.
- No live Home Assistant instance, physical Android phone, browser TV or NVIDIA Shield was available for runtime verification.

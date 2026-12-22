# STARFALL 10.0.0 — The Living Galaxy

## Visual foundation
- Added a deterministic deep-space starfield to the player command map.
- Added animated, owner-colored trade-lane traffic and clear inactive-route styling. Routes are drawn beneath settlements and major map entities so they do not obscure tactical information.
- Added subtle orbital network halos around the player's colonies.
- Added a persistent map-effects toggle. The setting respects the operating system's reduced-motion preference by default and can be changed at any time from the map controls.
- Added a trade-lane legend entry and accessible button labels.
- Kept the TV bridge renderer's existing cinematic nebula, planet, radar and animated trade-lane effects intact.

## Platform and release
- Updated server health/version reporting to 10.0.0.
- Updated Node package and lockfile versions.
- Updated Android phone and Android TV app version metadata to 10.0.0.
- Preserved the existing campaign schema; no campaign reset or save migration is required.
- Added release regression tests for map effects, trade-route visualization and cross-platform version consistency.

## Existing systems carried forward
The release retains the civilization creator, physical-force attunements, 40 scenario maps, procedural galaxy controls, autonomous rival empires, optional Lite LLM planning, resource production, diplomacy, trade routes, unique discoveries, commander recovery and The Beyond progression from the 9.x codebase.

## Verification boundaries
Automated tests and JavaScript syntax checks are run for this release. Docker image build, live Ollama inference, Android APK builds, and real Shield/phone browser testing require the user's host devices and are not represented as completed here.

# STARFALL 4.1.0 — The Living Civilization Update

## Tactical battle launch fix
- The engagement prompt now attaches its click handler before returning from the inactive-battle render path. Previously the button was rendered but its listener was only attached in the active-battle branch, so it did nothing.
- The button temporarily disables while the server processes the request and restores the prompt with a visible error if the request is rejected.

## Civilization development
- Captains explicitly choose technologies; the turn resolver no longer silently auto-selects the next research project.
- Research discoveries are shared across the civilization. Existing per-captain research progress remains intact, while completed technology unlocks for all crew members.
- All captains can found colonies, develop allied settlements, and create trade routes. Builder and Settler specialties grant a construction/colonization cost advantage instead of locking core civilization actions behind one class.
- Cities grow beyond population five, with escalating growth requirements, a higher capital population cap, and additional capacity from Habitat Arcologies.
- Population and housing increase colony territorial influence radius. The server recalculates borders after each production cycle, and the existing TV/phone map border renderers display the expansion.
- Added the Habitat Arcology district and clearer city-tier, population-cap, growth-progress, and territorial-radius information in the Empire interface.
- Shared technology migration merges discoveries already researched by individual captains into the civilization technology record.

## Validation
- `npm test`: 20 tests passing.
- `node --check`: engine, campaign, turn, and phone client JavaScript syntax checks pass.
- Tactical server-side battle creation tests continue to pass; the browser prompt binding has a regression test.
- Full Docker/browser session and Android APK builds have not been run in this environment. Android source project metadata is updated to 4.1.0; packaged APKs remain legacy binaries.

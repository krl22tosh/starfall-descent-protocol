# STARFALL 3.1.0 — Campaign Director

## Campaign systems
- Replaced the fixed four-operation rotation with a server-authoritative adaptive director.
- Expanded the mission pool to seven operation families: exploration, expansion, combat, science, diplomacy/trade, investigation, and logistics.
- Mission selection considers current campaign activity, faction reputation, and recent operation history.
- Added optional bonus objectives with independent progress and additional rewards.
- Added persistent campaign reputation for Concord, the Choir, the Syndicates, and Helix.
- Added chapter progression every four completed operations.
- Existing v3.0 saves retain their active mission and are migrated to the new optional-objective schema without resetting the galaxy or crew.

## Player-facing updates
- TV and phone campaign panels now show chapter, operation type, and optional bonus progress.
- Updated server health/version reporting, GM build label, package metadata, and Android source project version metadata to 3.1.0.

## Validation
- `node --test`: 9 tests passed.
- JavaScript syntax checks passed for server, game engine, campaign director, tactical battle, turn resolution, and browser clients.
- Android APKs are not rebuilt by this release; existing APK files remain legacy binaries. The web clients are served by the updated game server.

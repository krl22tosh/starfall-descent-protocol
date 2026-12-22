# STARFALL 7.0.0 — The Strategic Turn

## Core game pacing
- Reverted the galaxy simulation to deliberate, turn-based strategy. There is no background movement, enemy attack timer, economy timer, or automatic cycle progression.
- Players can inspect, plan, move, explore, settle, research, construct, recruit and manage their civilization without a real-time clock pressuring them.
- Added an explicit END TURN control. Rival factions, world events, production, logistics, diplomacy, and the Leviathan advance only when every active player has submitted their turn.
- Co-op campaigns wait for all connected crew members; the Game Master can still force-advance a stalled turn.
- Fleet movement and action points reset at the start of each new turn. Existing turn resolution, production queues, AI factions, campaign events and victory conditions are retained.
- Existing saves migrate to turn-based pacing without deleting campaign data, player identities, or the admin token. All players are returned to an actionable planning state on migration.

## Controls and navigation
- Replaced the passive LIVE RTS status with a large, explicit END TURN button and clear waiting/resolving states.
- Empire sections are now all visible in one scrollable page; section shortcuts scroll to Civilization, Research, Cities & Military, Captain, Relics, and Diplomacy.
- Intel is a scrollable page with operations, contracts, crew, achievements and ship's log.
- Improved mobile scrolling and removed dependence on CSS `:has()` for core Empire navigation.
- Clearer touch targets, stronger focus rings, and larger readable controls.

## Readability
- Switched to a clean Arial/Helvetica/system font stack.
- Raised baseline type sizes, brightened secondary text, increased panel spacing and improved contrast.
- Increased mobile resource labels, panel headings, log text and action controls.

## Compatibility
- Preserves the expanded 120 × 72 map, fog of war, faction sensor detection, protected opening, settlement and production systems, and Home Assistant integration API.
- No APKs compiled in this release.

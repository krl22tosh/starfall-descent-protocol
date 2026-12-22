# STARFALL 4.0.0 — Complete Campaign Upgrade

This release delivers phases 3.2, 3.3, and 4.0 on top of the 3.1 campaign foundation.

## 3.2 — Tactical Warfare
- Tactical arenas now include destructible-free asteroid blockers, defensive cover, and ion hazards.
- Weapon attacks validate line of sight; cover reduces damage and hazards apply round-end damage.
- Hostile ships advance around obstacles to establish firing solutions rather than attacking from any distance.
- Captain abilities are available in tactical rounds: Broadside, Overload, Phase Cloak, Repair Wave, Mind Rift, Field Fabricator, Trade Network, Found Colony, and Deep Scan tactical support effects.
- The TV battlefield overlay marks terrain and shows Leviathan phase status.

## 3.3 — Captain Specializations & Equipment
- Assault, Guardian, and Support specialization trees with prerequisite nodes.
- Captains gain one skill point per level after their first level.
- Persistent inventories and equipment slots for weapons, armor, and ship cores.
- Craftable rare and epic equipment; purchases validate shared resource balances server-side.
- Phone controller Empire tab includes skill training, crafting, and equipment fitting.

## 4.0 — The Leviathan Campaign
- Four narrative acts: Echoes in the Dark, The Hive Ascendant, A Fractured Concord, and Descent Protocol.
- Act IV begins when the Void Leviathan awakens, even if the crew has not completed every optional campaign operation.
- Tactical Leviathan encounters evolve through three phases, with shield restoration, hull recovery, increased attack pressure, and rift hazards.
- Defeating the Leviathan tactically completes the finale and grants shared campaign rewards.
- Campaign schema migration preserves the existing galaxy, crew, resources, mission history, and progression.

## Validation
- `node --test`: 14 tests passing.
- JavaScript syntax checks: all project JavaScript files pass `node --check`.
- Full server/container startup was not validated in this build environment because npm dependency installation timed out.
- Android APKs were not rebuilt; the included APKs remain legacy 2.7.6 binaries. Android project source version metadata is updated to 4.0.0.

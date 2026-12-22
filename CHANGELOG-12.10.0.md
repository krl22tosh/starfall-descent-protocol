# STARFALL 12.10.0 — Audit Release

## Bugs fixed
- **Wonders never completed.** Queued wonders were looked up only in the building table, so the cost was paid and the project silently vanished. They now complete, grant XP, announce themselves and award the Wonder Maker achievement.
- **Wonder races.** Two civilizations can no longer queue the same wonder; a stale duplicate is refunded instead of built twice.
- **Severe turn-time bug.** Auto-explore ran a whole-map pathfind per candidate hex per unit, so turns took 3–10 s. Pathfinding now uses a binary heap (identical paths) and auto-explore floods once per unit.
- **Spawn safety.** Rivals begin as expeditions with no strongholds, so the spawn check always saw "no hostiles". Captains could start beside a rival hive (13 of 120 sampled spawns in 12.9.1). The check now uses rival start positions, fleets and colonies, and the opening settler is placed on the adjacent hex that reaches the most settlement sites (17 of 120 spawns previously had no reachable second site; now 0).
- **Queued buildings** now count toward builds, XP and the Builder mission.
- **Cancelling a city project** refunds its cost (full if no work done, otherwise half).
- **A construction hex lost mid-build** is relocated to the nearest free hex, or refunded, instead of silently voiding the project.
- **Turn resolution is fault-tolerant.** Each phase is isolated and logged (`g.faults`); one failing subsystem can no longer freeze the campaign or double-pay income on retry.
- "Training shield disengaged" no longer spams the log every cycle after cycle 13; players with no surviving fleet no longer stay "ready" forever.

## Gameplay loop upgrades
- **Research queue** (up to 5). Queued projects start automatically when the current one finishes.
- **City build queue** holds three projects, with hex reservation and capacity checks.
- **End-turn readiness**: idle cities, idle units and missing research are counted; the End Turn button shows the count and asks for a second tap.
- Advisor flags cities with nothing in production.

## UI
- Research queue panel on the Research tab; queue progress bars and CANCEL buttons in the city production sheet; armed/idle End Turn styling.

## Tests
- 316 tests, 0 failures (up from 305 with 5 failing). Four stale construction tests were updated for turn-based building; 11 new regression tests added in `test/12-10-0-audit-fixes.test.js`.

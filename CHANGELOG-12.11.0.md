# STARFALL 12.11.0 — Directives, Streaks & Salvage Caches

Includes everything from 12.10.0 (audit fixes, see `CHANGELOG-12.10.0.md`) and the 12.9.2 Pathfinder / Intel / city-placement release.

## Merged from 12.9.2
- Auto-explore is resolved only by `Expansion.tick` (the duplicate resolver in `turn.js` that moved scouts twice per cycle is removed). Map-dock AUTO EXPLORE orders register in the Galactic Intel explorer network.
- Explorer camera-follow events on the TV client.
- City building placement highlights only hexes that satisfy the building's real placement rules.
- The 12.9.2 package shipped one stale assertion (10.6.3) that still looked for auto-explore in `turn.js`; it now checks `expansion.js`.
- The 12.10.0 pathfinding speed-up lives on in the shared heap-based Dijkstra.

## New: the Command Loop
- **Command Directives.** Every captain always holds three live goals: QUICK (3 cycles), MEDIUM (5) and STRETCH (8). Targets scale with the campaign, are drawn from seven templates (chart space, build, research, found a city, destroy fleets, claim territory, investigate anomalies), never repeat back to back, and pay out the moment they are met. Goals that need a city or a settler only appear when they are achievable.
- **Momentum streak.** Each cycle with at least one completed directive extends the streak. Rewards gain +10% per streak step (up to +100%). Every fifth step earns a Streak Shield (max 2) that forgives one quiet cycle. No streak pressure before your first city exists.
- **Full Spectrum.** Clearing all three directives pays a bonus cache and bonus XP.
- **Salvage Caches.** Directives recover caches. Opening one rolls COMMON / RARE / EPIC / LEGENDARY. Higher tiers add research, a production surge on city queues, a deep scan that reveals distant space, and for LEGENDARY a skill point and a full fleet restoration. **Pity timers** guarantee a RARE within 4 caches, an EPIC within 10 and a LEGENDARY within 30.
- **Near-miss nudges.** The advisor flags a directive at 60%+ and waiting caches.
- **UI.** Directives panel in the command rail with tier colours, progress bars, countdowns, a last-cycle warning, streak/multiplier/shield meter, shield progress pips, and a rarity-glow cache reveal with haptics. Completion and streak toasts. Respects reduced-motion.
- Server: `openCache` action; directive progress is checked after every action and every cycle; failures are isolated and logged.

## Tests
- 329 tests, 0 failures. 19 new regression tests cover directives, streak/shield rules, expiry/refill, pity bounds over 200 caches, the engine action, long autoplay, advisor nudges, plus all 12.10.0 audit fixes.
- Headless fuzz (random valid and garbage actions) and a live-server socket smoke test pass.

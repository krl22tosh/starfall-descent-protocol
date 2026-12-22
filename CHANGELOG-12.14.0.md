# STARFALL 12.14.0 — Living Loop

Built on 12.13.0 (Progressive Salvage, 33 unique units), which itself carried 12.11 (directives), 12.10 (audit) and 12.9.2 (pathfinder).

## Packaging correction (please read)
Earlier packages from this line (12.10–12.13) accidentally shipped a `data/` folder containing a test save with two throw-away captains, **"Smoke" and "Loop"**. `docker-compose.yml` mounts `./data`, so a fresh deploy from those packages would have started with those captains. This release ships **no** `data/` folder, and `scripts/release.sh` now excludes it. If you deployed from a 12.10–12.13 package, delete `data/campaign.json` on the server (or start a new campaign from the GM page) to remove them.

## Fixed
- Version metadata realigned: 12.13.0 left `package.json` at 12.13.0 while `server.js` and the Android projects said 12.11.0, which failed 7 release-metadata tests. Everything now reads 12.14.0.
- The near-miss advisor test now follows the per-player exploration model introduced in 12.12.

## Gameplay
- **Directive reroll.** Swap any unfinished directive for a new one. First reroll each cycle is free, extras cost 10 influence.
- **Crew Goals (co-op).** One shared objective; every captain's progress is pooled and everyone is paid when it lands. Chained goals build a crew streak.
- **Rivalry Races.** First captain to the target wins 2 caches; everyone else is paid in proportion to progress, so nobody leaves empty-handed. Needs two or more captains.
- **Captain Training.** A five-step guided opening (found, research, build, explore, hold three cycles) that pays out as you learn and ends with 2 caches.
- **Eras.** Five eras of 20 cycles each. Each change grants a cache and fires a rotating event (windfall, industrial surge, deep signal).
- **Catch-up.** A captain far behind the leader (score under 60% / 35%) earns +25% / +50% directive and cache rewards, plus an extra relief cache each era.
- **Victory Path.** Live progress toward every enabled victory condition, sorted by closeness.
- **Faction personalities.** The Choir (zealot) never forgets a slight and covets cities with wonders. The Syndicate (opportunist) preys on the weakest city and sells protection. Helix (technocrat) trades research for crystals. Kills build grudges that redirect faction AI; accepted offers build favor. The Choir stays lore-locked and never bargains.
- **Offers.** Syndicate tribute buys an 8-cycle truce; Helix trades research for crystals. Offers last three cycles; accept or decline from your phone.

## Screens
- **TV:** adaptive graphics quality (steps down below ~38 fps, recovers slowly and never oscillates), colour-blind-safe palette (Okabe-Ito), large-text mode, reduced-motion support, a Command Loop card (era, crew goal bar split by contributor, race standings, streaks, victory route), and cinematic moments with letterbox bars and camera moves for new eras, epic/legendary/unique caches, crew goals, race results, Full Spectrum and graduations. Settings via the gear button or keys **G / P / T**.
- **Phone:** training card, reroll buttons, crew goal, race standings, offers with accept/decline, faction personalities and grudges, era and victory routes, relief-bonus badge, colour-blind palette toggle.

## Tooling
- `npm run playtest` — bots play full campaigns through the real entry points and fail on any broken invariant (cycle stalls, faults, negative resources, missing directives, unserializable state, slow cycles), then print balance numbers.
- `npm run fuzz` — random valid and garbage action fuzzer.
- `npm run release` — builds both APKs, runs the whole suite and a playtest, verifies signatures, writes checksums and packages a zip (excluding `data/` and `node_modules/`).
- **Telemetry:** `GET /api/telemetry` and a live dashboard at `/telemetry.html` (cycle time, idle assets per captain, directive completion, cache rarity mix, crew goals, faults).
- Both playtest and fuzz run inside `npm test` as standing checks.

## Compatibility
All new state is additive. Existing saves load (verified by a save/reload test), and the Android apps are WebView clients of the same server, so previously installed apps keep working. The APKs are rebuilt at 12.14.0 (versionCode 12140) and update earlier installs in place.

## Not done in this release
Readability work on the big map (distinct silhouettes, zoom-dependent labels), a unified art-direction pass, and per-faction visual identity were not attempted: they need to be judged on a real TV and I could not view one. Reward numbers are first-pass values; see the bot baseline in BUILD-RESULTS-12.14.0.txt, which reflects bots, not people.

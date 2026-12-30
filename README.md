# STARFALL 12.38.2 — Phone drawers on-screen + portrait layout lanes

A server-authoritative, multiplayer 3D galactic strategy game for browser, Android phones and Android TV / NVIDIA Shield, with a read-only spectator renderer that publishes live HLS video for Jellyfin DirectCastTV. See `CHANGELOG-12.38.2.md` for this release (COMMAND/ORDERS drawers actually slide on-screen — the closed-state ID transform outranked the open class; 412px portrait lanes so advisor/minimap/legend/right-rail no longer overlap; previous `CHANGELOG-12.38.1.md` Leviathan camera FOLLOW opt-in + sprite, previous `CHANGELOG-12.38.0.md` turret buildings as immobile units with range/HP/targeting/XP, Civ-style strength preview, melee/ranged/siege, terrain, flanking/support, fortify, city defense, unit promotions; previous `CHANGELOG-12.37.1.md` TV build fix, `CHANGELOG-12.37.0.md` declutter/fog/multi-select) (Phases 4–7 relanded onto main after their stacked merges missed it, plus the Christmas playtest fix batch; phase detail in `CHANGELOG-12.32.0.md` … `CHANGELOG-12.35.0.md`), `INSTALL-12.8.0.md` / `UPGRADE-12.9.1.md` for installation, and the **Android APKs** GitHub Actions workflow artifacts for prebuilt Android and Android TV APKs (see `android/README.md` / `androidtv/README.md`).

## Screenshots

Real gameplay from an isolated 12.38.2 test campaign (three captains, colonies founded, advanced to cycle 25):

![STARFALL galaxy map on the TV view, with colony territories and fleets](docs/screenshots/screenshot-01-galaxy-map.svg)

![A colony city panel with buildings, research, and unit orders](docs/screenshots/screenshot-03-city.svg)

![The Void Leviathan roaming the galaxy on the TV view](docs/screenshots/screenshot-05-leviathan-tv.svg)

![Captain console with advisor and diplomacy contact](docs/screenshots/screenshot-02-captain-console.svg)

![STARFALL captain view on a phone](docs/screenshots/screenshot-06-phone-view.svg)

## Play it — itch.io early access (launching)

STARFALL: Descent Protocol is coming to itch.io as pay-what-you-want early access ($0 minimum, $5 suggested): **https://krl22tosh.itch.io/starfall-descent-protocol**

> Note: the itch.io page is in draft until launch publish, so that link may not resolve for visitors yet. It goes live when the page is published.

The itch.io download is a self-hosted server zip (Node.js 18+, `npm ci && npm start`, then captains join from phone/browser on your LAN and the shared TV view goes on the big screen). It was clean-install tested from the packaged zip: server started, captains joined, colonies were founded, and the campaign advanced to turn 25. Current packaged version: **12.38.2**. A 12.39.0 fix batch (TV overlay stacking, fleet labels, reactor duplicate, GM roster/version, close buttons on all menus) is in progress and not shipped yet.

STARFALL is AI-assisted development directed, playtested, and shipped by Karl — design decisions, testing on real phone/TV hardware, and release calls are his; AI writes most of the code. Early access means balance and UI are still being tuned in public.

## Links

- **itch.io (early access, launching):** https://krl22tosh.itch.io/starfall-descent-protocol — pay-what-you-want, $0 minimum / $5 suggested, self-hosted server zip. Page is in draft until publish, so the link may not resolve for visitors yet.
- **GitHub:** https://github.com/krl22tosh/starfall-descent-protocol — source, issues, and releases. More projects: https://github.com/krl22tosh
- **WordPress devlog (11 Binary 00):** https://11binary00.wordpress.com/ — human-led, AI-assisted project journal where STARFALL is built in public.

The sections below describe the feature history this release builds on.

## 10.12.0 — Living Frontier

- **The universe expands:** autonomous explorers do not merely reveal a fixed map. When they exhaust mapped adjacent space, they generate and enter a connected new hex. New systems, resource fields, hazards and rare anomalies become permanent campaign geography.
- **Deterministic generation:** frontier coordinates are generated from campaign seed and location; discovered tiles persist in the existing campaign save.
- **Independent civilizations:** autonomous powers explore, found frontier colonies, trade and manage stability without waiting for player contact.
- **First contact:** choose scientific translation, trade overtures, cultural exchange or defensive cooperation. Language and trust develop over multiple interactions.
- **Living planets:** colonies track climate, biome, environmental health, stability and development; infrastructure influences their long-term trajectory.
- **Galactic events:** solar storms, trade booms, rogue worlds, migration waves, ancient transmissions, market shocks, stellar blooms and wormhole instability.
- **Ancient Galactic History:** persistent fragments reveal the traces of earlier galactic cycles and the mystery behind the frontier.
- **The Beyond:** deep exploration and frontier milestones unlock an additional adventure layer.
- **Galactic Great Works:** Dyson Swarm, World Engine, Quantum Gateway, Stellar Forge and Galactic Defense Network megaprojects.
- **Civilization chronicle:** milestone, event, discovery, first-contact and megaproject records persist with the campaign.
- **Corporate powers:** independent corporations grow capital, influence and sector specialization.
- **Mercenary companies:** hire named security, assault or survey forces under finite contracts with recurring upkeep.
- **Alien ecosystems and civil stability:** colonies track biodiversity, native life, environmental health and unrest; stable development can restore order.
- **Galactic news network:** major developments are collected into a persistent campaign news feed.
- **Scientific rivalries:** technology competition with independent powers is tracked over time.
- **Living Frontier UI:** new in-game panels display frontier regions, independent powers, first contact, Great Works, galactic events and history.

## Existing 10.11.0 systems retained

- Hybrid autonomous explorers with player priorities.
- Hybrid resource economy, visible deposits, extraction and physical logistics.
- Integrated Academy and Quantum Run.
- Galactopedia reference database.
- Existing city/planet development, military roster, commander progression, logistics, diplomacy, economy, espionage, storylines, threats and scenario generator.

## Run with Docker

Use the Docker workflow and environment configuration already supplied with your deployment. The Docker build installs the Node dependencies. Preserve your existing `data/` directory and `.env` file when updating. See `UPGRADE-10.12.0.md`.

## Verification

See `BUILD-RESULTS-10.12.0.txt`. The full automated Node suite passes 227/227 tests. A live server startup, Docker build, APK build and Shield test were not performed in this environment.


## 10.13.0 interface and audio rework

- `/play` is the browser captain console. Desktop uses a three-zone bridge; narrow browser windows use a map-first layout with slide-out command drawers.
- `/app` now opens `/play?surface=app` directly. It no longer nests the player page in an iframe, and the app surface has its own safe-area-aware touch layout.
- `/tv` remains a separate shared-screen Android TV theatre with its own layout and narration/subtitle treatment.
- On the TV, press OK once to enable audio. The narrator queue waits for that activation instead of losing the first line to autoplay restrictions. Voice narration is restored as the default during settings migration.
- The unit command dock and map-location action menu are mutually exclusive, preventing the overlapping ship-control panels reported in 10.12.

See `CHANGELOG-10.13.0.md` and `UPGRADE-10.13.0.md`.


## 10.14.0 — Illustrated Field Manual & Expanded Research

- Research is now presented as a readable, branch-based technology tree with illustrated nodes, prerequisite chains, current progress, practical effects, strategic timing, trade-offs and production unlocks.
- The tree now includes Logistics, Electronic Warfare, Orbital Warfare, Medicine, Exploration, Industry and advanced Void Navigation research.
- The production roster expands with dedicated survey, stealth, medical, logistics, orbital strike, construction and void-specialist vessels and ground formations.
- City production options now show unit artwork, role, battlefield purpose, statistics, deployment guidance and weaknesses before queueing.
- The Galactopedia now uses illustrated field-guide cards with expanded technical briefings instead of emoji placeholders and one-line descriptions.
- Fixed the unit roster merge to correctly read the server's object-shaped production catalogue.

See `CHANGELOG-10.14.0.md` and `UPGRADE-10.14.0.md`.

## 10.14.0 verification

The full Node test suite passes 239/239 tests. Engine and player-interface JavaScript syntax checks pass. A Docker build, live server startup, browser visual regression, physical Android / NVIDIA Shield test and signed APK build were not performed in this environment.

## 10.15 display and controller routes

- `/play` — desktop browser player console.
- `/mobile` — dedicated phone-browser controller (the player join QR opens here).
- `/app` — Android app entry point.
- `/tv` — Android TV display.
- `/browsertv` — browser-based TV command theatre with a dedicated browser-TV stylesheet.
- `/gm` — Game Master console.

The mobile browser controller and both TV views share the authoritative game server state; their layouts and input affordances are intentionally separate.

## Human–AI Collaboration & Credits

STARFALL is a human-directed project developed through an ongoing collaboration between its creator and AI development tools.

The project creator establishes the vision, game design, requirements, priorities, platform goals, and gameplay direction; evaluates builds; tests the experience; identifies defects; and decides which changes are accepted. AI tools assist as development collaborators with software architecture, implementation, debugging, research, test development, documentation, and iterative refinement.

The game's creative direction and product decisions are human-led. AI-assisted contributions are reviewed and directed by the project creator. This README describes a collaborative development process, not autonomous AI authorship.


## 12.16.2 — Stability & Release Integrity

- The repository release version is consistently read from `package.json`; the health endpoint and telemetry report the same value.
- Added safe default HTTP response headers and disabled Express's `X-Powered-By` disclosure. These changes do **not** alter Game Master routes, GM access, authentication, or the existing trusted-LAN access model.
- Preserved the current server-authoritative simulation, campaign saves, browser/TV protocols, and Android client compatibility.
- Added release-integrity and HTTP-header regression tests.
- Priorities for this release: make version reporting dependable, improve safe HTTP defaults, document known verification limits, and preserve the living frontier and existing campaign data.

## 12.16.2 verification status

Automated test coverage is added for release metadata and the HTTP security headers. This GitHub edit session did not execute the Node test suite, Docker build, bot playtest, browser visual tests, or physical Android / NVIDIA Shield checks. Treat those as pending verification before deployment.


## STARFALL 12.16.3 — Living Frontier

Autonomous explorers now retain the captain-selected exploration priority until explicitly changed or recalled. Equal-scoring frontier destinations use deterministic coordinate tie-breakers. This is an additive gameplay update; campaign saves, client protocols, and GM access behavior are unchanged. See `CHANGELOG-12.16.3.md` for details and verification status.


## STARFALL 12.16.4 — Living Frontier & Economy

This release adds persistent, one-time rewards for personally charted frontier discoveries, independent AI empire outposts that claim unoccupied star systems, and per-colony economic feedback covering production, food consumption, net resource rates, logistics, and shortages. Existing saves migrate additively. GM access and existing client protocols are unchanged. See `CHANGELOG-12.16.4.md`.


## DirectCastTV broadcast interface

This release adds a read-only spectator state endpoint at `/api/broadcast/state` and an M3U handoff at `/broadcast.m3u`. The M3U is enabled by setting `STARFALL_BROADCAST_STREAM_URL` to a separately produced HLS or MPEG-TS stream. A dedicated spectator renderer and video encoder are still required; the state API is not a video stream. See [docs/DIRECTCASTTV-BROADCAST.md](docs/DIRECTCASTTV-BROADCAST.md).


## 12.24.1 — Galactic Network Live Broadcast

- Adds a dedicated broadcast presentation mode and a Dockerized Chromium/FFmpeg spectator renderer that captures the live STARFALL Browser TV display and publishes HLS on port 8088.
- Adds the DirectCastTV channel 879 playlist handoff at `/broadcast.m3u`, persistent HLS segments, renderer health checks, and setup documentation in `docs/DIRECTCASTTV-BROADCAST.md`.
- The spectator is read-only: it follows the shared TV presentation and does not join as a player or issue game commands. See `CHANGELOG-12.24.1.md` for deployment and verification notes.

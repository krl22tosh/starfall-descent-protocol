# STARFALL 12.16.1 — Readable Map, Nearest Sites

A server-authoritative, multiplayer 3D galactic strategy game for browser, Android phones and Android TV / NVIDIA Shield. See `CHANGELOG-12.16.1.md` for this release, `INSTALL-12.8.0.md` / `UPGRADE-12.9.1.md` for installation, and `dist/README.md` for the prebuilt Android and Android TV APKs.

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

## Documentation

- [Installation and operations](INSTALLATION.md)
- [Player guide](PLAYER-GUIDE.md)
- [Game Master guide](GAME-MASTER-GUIDE.md)
- [Android and NVIDIA Shield guide](ANDROID-TV-GUIDE.md)
- [Home Assistant integration guide](HOME-ASSISTANT-GUIDE.md)
- [Configuration reference](CONFIGURATION-REFERENCE.md)
- [Troubleshooting](TROUBLESHOOTING.md)
- [Project story / article draft](docs/WORDPRESS-POST-DRAFT.md)

## Human–AI Collaboration & Credits

This is a human-directed project developed with AI assistance. I set the goals, priorities, design direction and acceptance decisions, and I review and test the work.

I used Claude, ChatGPT, and Google AI tools, all on their free tiers. I regularly bounced ideas, proposed implementations, and answers between the assistants: I would ask one system for an approach, take it to another for critique or alternatives, compare disagreements, and iterate. This informal cross-review process helped me explore options and catch issues, but it does not guarantee correctness.

The AI tools assisted with research, architecture, implementation, troubleshooting, test ideas, and documentation. The project direction and final decisions remained mine. This is not a claim of solo hand-written development, nor a claim that AI autonomously designed, validated, or shipped the project.


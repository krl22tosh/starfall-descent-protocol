# STARFALL 10.11.0 — Frontier, Academy & Galactopedia

## Interface and command presentation
- Added a rounded, layered strategy interface for the Empire screens, designed for touch-first captain consoles and readable large-screen use.
- Added Frontier, Academy and Galactopedia sections without replacing the existing Bridge, Empire, Intel or Game Master flows.

## Frontier exploration and settlement intelligence
- Added persistent autonomous explorer assignments with player-selected priorities: balanced, uncharted territory, special tiles, resources, settlement candidates, and signals/mysteries.
- Explorers advance through safe frontier hexes each command cycle, reveal map sectors, trigger existing special-tile rewards, and record settlement recommendations with nearby deposits and hostile-contact scoring.
- Added recall controls and persistent expedition reports.

## Resources, logistics and planetary development
- Added controlled-deposit mining installations with finite reserves and cycle-based extraction. Existing strategic resource markers remain visible on the map and in the selected-hex inspector.
- Added moving, visible supply tender ships that carry cargo between owned colonies and deliver after route travel time.
- Added specialized planetary districts (industrial, agriculture, science, commercial, mining, military, energy, financial, logistics, cultural and residential). Districts occupy a real open city hex and provide recurring output.
- Existing city tiers, building upgrades, automated extractors, trade systems and logistics remain compatible.

## Academy and knowledge systems
- Added Quantum Run, an endless runner with procedural platform gaps, obstacles, moving platforms, collectible data shards and periodic gravity inversion. Keyboard and touch controls are supported.
- Added science and nature challenges, including a draggable coefficient-placement Molecular Architect puzzle for balancing chemical equations.
- Academy rewards are optional and cosmetic/progression-oriented. Server-side answer replay and run-reward limits reduce reward farming.

## Galactopedia and military catalog
- Added searchable Galactopedia sections for units, buildings, technologies, terrain, resources, factions and galactic threats, with descriptive field-reference entries.
- Added common recruitable ground formations and starship designs to the actual production catalogs, including anti-armor, sniper, engineer, electronic-warfare, siege, orbital-drop and assault-drone forces, plus corvettes, missile/stealth frigates, heavy cruisers, battlecruisers, battleships, siege cruisers, repair, mining, survey, colony, construction and supply vessels.
- Existing civilization-exclusive units remain distinct from the expanded common roster.

## Compatibility
- Campaign expansion data is additive under `campaign.json` in `g.starfall`; existing campaign saves, player identities, tokens, `.env`, and `data/` contents are preserved.
- Android phone and Android TV version metadata updated to 10.11.0 (versionCode 10110). No APK was built in this release pass.
- Health endpoint reports 10.11.0.

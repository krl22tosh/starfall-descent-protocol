# STARFALL 10.12.0 — Living Frontier & Galactic Age

This release layers a persistent galaxy simulation onto existing campaigns. Existing saves, map tiles, player identities, and configuration are preserved.

## Added
- **Living Frontier:** deterministic, seed-based frontier region records are generated and persisted as autonomous survey craft chart outer sectors. Region identity, phenomena, depth, system count, discoverer and discovery cycle persist in the campaign save.
- **Independent civilization simulation:** AI powers advance exploration, colonies, trade and stability on their own schedule, independent of player contact.
- **First contact:** science, trade, culture and defense approaches consume their relevant resources and advance language translation and trust with independent civilizations.
- **Planetary simulation:** each colony tracks climate, biome, environmental health, stability and urban development; biosphere/housing infrastructure influences its trajectory.
- **Galactic events:** deterministic periodic events affect the campaign economy/research and enter the persistent history.
- **Ancient Galactic History:** exploration and region milestones reveal a multi-fragment previous-civilization mystery.
- **The Beyond:** a persistent milestone unlocks the next frontier layer after substantial exploration.
- **Galactic Great Works:** Dyson Swarm, World Engine, Quantum Gateway, Stellar Forge and Galactic Defense Network projects with costs, multi-cycle construction and completion records.
- **Civilization milestones and chronicle:** first colony, orbital industry, interstellar network, deep frontier, ancient truth and Beyond milestones are recorded once.
- **Live state API:** the GM/TV/player state includes the Living Frontier data model for future interface panels.

## Design and safety
- Simulation is deterministic from campaign seed and turn; no LLM controls game rules.
- Work progresses once per campaign cycle; event cadence is low-frequency for older hardware.
- The module is additive and initializes missing fields for older campaign saves.
- No campaign reset, save deletion, configuration rewrite, APK build or server deployment is performed by this archive build.

# STARFALL 9.0.0 — Galactic World Generator

## Campaign creation and maps
- Adds 40 named, categorized handcrafted galaxy scenarios with canonical deterministic seeds and scenario descriptions.
- Adds Game Master Galactic World Generator with size, shape, star density, buildable-world ratio, resources, hazards, rival and neutral empire counts, interstellar distance, ancient-site and Unique-discovery frequency, event toggle, victory selection, sandbox mode, seed, and randomized scenario contents.
- Campaign setup is authenticated through the existing Game Master administrator token and preserves returning player IDs, tokens, civilization profiles, and resource reserves.
- Galaxy size and density now change the actual number of star-system tiles on the existing strategic board. Buildable-world and resource settings are applied to generated systems.
- Adds strategic nebula, asteroid, black-hole and radiation-belt terrain overlays. Existing tile movement costs continue to govern nebulae, asteroid fields and black holes.

## Civilization identity and progression
- Adds 31 physical-force attunements to civilization creation: the four recognized fundamental interactions plus clearly identified speculative fields and phenomena.
- Attunement contributes a small recurring strategic yield; speculative fields are framed as research paths rather than established controllable forces.
- Adds deep-space, interstellar infrastructure, void-navigation and exotic-propulsion technologies. Remote colonization is gated by researched travel capability.

## Galaxy simulation
- Adds campaign-wide Unique-discovery registry entries, including singular heroes, units, artifacts, megastructures and technologies.
- Adds The Exchange relationship progression, early founding-partner window, resource-trading unlock and preferred-partner auction unlock state.
- Adds recurring galaxy-wide events and a persistent campaign chronicle.
- Adds autonomous AI empire economic and research progression, persistent agendas, and independent AI diplomacy/war relationship state. Existing faction turn AI continues to handle movement, exploration and combat.
- Adds selectable military, economic, technological-ascension and diplomatic victory conditions plus sandbox campaigns.
- Adds hero recovery: a fallen commander can be restored at the capital after three cycles for credits and crystals.

## Compatibility and data safety
- Existing campaign saves are migrated additively when loaded. Existing `data/` and `.env` must be preserved during upgrades.
- Existing Home Assistant no-iframe player launcher remains unchanged.
- The 40 scenarios carry canonical seeds and shape-aware system placement. Scenario contents can be randomized while retaining the selected scenario's broad identity.
- GM enemy counts support up to 12 strategic AI empire records and neutral polity records; the original three rival powers remain the fully map-native military factions, with additional empires represented in the strategic simulation layer.

# STARFALL 8.3.0 — Civilization Foundry

## New civilization creation flow
- Replaces the faction-style onboarding emphasis with a player-authored civilization profile.
- Adds species, origin, government, doctrine, homeworld, cultural trait, flaw, and founding perk selectors.
- Adds an eight-attribute SPECIAL allocation system with eight bonus points above the baseline of 4.
- Separates civilization identity from the captain's expedition class.
- Adds a distinct civilization name field.
- Saves the profile on the player civilization and exposes it to the Empire interface.
- Species, origins, governments, homeworlds, traits, perks, and SPECIAL attributes alter starting resource reserves; doctrine selects an opening empire policy.
- Server-side validation sanitizes selections and clamps SPECIAL points to prevent client-side over-allocation.

## Compatibility
- Existing campaigns and player records remain valid; older civilizations receive safe default profile values when newly created.
- Existing `data/` and `.env` files must be preserved during upgrades.
- Home Assistant integration remains the no-iframe 1.6.0 panel from 8.2.1; this release does not require changing it.

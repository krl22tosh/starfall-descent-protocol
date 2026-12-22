# STARFALL 7.1.0 — Navigation & Fleet Silhouettes

## Navigation fixes
- Main BRIDGE / EMPIRE / INTEL navigation now uses one explicit activation function, updates active and accessibility states, and resets the destination scroll position.
- Empire section shortcuts now calculate their position inside the Empire scroll container and scroll that container directly, rather than relying on browser `scrollIntoView` behavior.
- Kept the single-page Empire layout and scrollable Intel operations page.

## Distinct unit visuals
- Corrected map rendering to prioritize each fleet's actual `unitDesign` instead of its generic class/type.
- Added separate vector silhouettes and role hardware for every produced starship: gunboat, frigate, destroyer, cruiser, carrier, dreadnought, command vessel, supply convoy and precursor interceptor.
- Added distinct ground-unit silhouettes for settlers, scouts, explorers, rangers, marines, heroes, mechs, artillery, miners, engineers, defense engineers, beacon tenders and terraformers.
- Rival faction silhouettes remain faction-styled.

## Compatibility
- Preserves 7.0.0 turn-based pacing, campaigns, saves, server protocol, and Home Assistant API.
- No APKs compiled in this release.

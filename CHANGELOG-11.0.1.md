# STARFALL 11.0.1 — Expedition & Settlement Clarity

## /play interface
- Added a small dismiss (×) control to the narrator bubble so it can be removed without obscuring the unit command area.
- Added a compact first-expedition guide that remains visible until the first colony is founded.
- Clarified the starting roster: one Flagship and one Settler Convoy; no starting city and no separate Envoy unit.
- The Settler Convoy is selected automatically at the start, while the Flagship remains available in the Unit Command selector.
- Added a one-tap “Select Settler to Found Home” shortcut and clearer command guidance.

## Founding and development
- Removed a client-side settlement-distance restriction that disagreed with the server's legal founding rules. The server remains authoritative for occupied systems, hostile territory, buildability and costs.
- New foundations begin as an Orbital Space Station, then evolve through Planetary Colony, Planetary City, Metropolis, Megalopolis and Planetopia as the city tier is upgraded.
- Added a distinct orbital-ring map treatment for the initial station and a planetary ring treatment for Planetopia.

## Flagship loss
- Losing the flagship no longer strands a surviving expedition. An emergency command ship is dispatched damaged at a surviving capital/colony or surviving Settler Convoy position.
- The replacement begins with no movement or action points, requiring the player to regroup and repair it. Existing commanders and campaign progress are retained.

## Compatibility
- Save migration remains additive; existing colonies retain their existing tier and develop using the new stage labels.
- No existing campaign save or `.env` file is overwritten by this package.

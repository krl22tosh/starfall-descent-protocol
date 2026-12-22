# STARFALL 6.2.0 — Expeditionary 4X & Resource Logistics

## New campaign start
- Each captain begins with a flagship and one Settler Convoy, with no player-owned city.
- Starting positions are chosen to provide access to nearby resource deposits. A recommended nearby star system is highlighted on the player map, including nearby deposit types.
- The first settlement becomes the capital and receives a Shipyard.

## Resource economy
- Strategic deposits are much rarer than before and now have finite reserves.
- Mining Rigs automatically travel to deposits, mine a cargo load, return to the closest friendly city, deliver the stockpile and repeat.
- Exhausted deposits disappear from the resource map. Existing static mines are retained for compatibility with older saves, but the player UI no longer offers the old build-a-mine action.

## Player controls and map
- Fleet and city markers have stronger dark backplates, faction outlines and labels so they remain visible against the galaxy.
- Resource nodes use brighter, high-contrast diamond markers.
- Map pointer coordinates now use canvas-relative client coordinates, fixing touch offset errors. Touch targets are larger and map controls sit above the canvas.

## Home Assistant Player Bridge
- Player iframe now uses a full-height minimum viewport and width-constrained flexible sizing to remove the partial gray lower panel.
- Integration version 1.4.0. GM panel remains unchanged.

## Difficulty balance
- Hostile factions may approach during the opening, but cannot damage player ships or colonies during the first five strategic cycles. Normal hostility resumes from cycle six.

## Upgrade safety
- Existing campaign data, map, player identities and `admin-token.txt` are preserved.
- New expeditionary starting rules and resource placement apply to new campaigns only. Existing map resources are not regenerated.

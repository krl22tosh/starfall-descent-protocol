# STARFALL 6.3.0 — Map-first Player Bridge

## Player command layout
- Rebuilt the player Bridge around a full-height galaxy map, centered as the dominant play surface.
- Added persistent left command rail for strategic status, campaign objectives, resources and fleet/flagship status.
- Added persistent right command rail for selection details and contextual orders.
- Side rails independently scroll without shrinking the map; the map occupies all remaining viewport space.
- On narrow touch screens, the map fills the screen and Command / Orders drawers open from the sides.
- Added Escape and close controls for the mobile side drawers.
- Kept Empire, Intel and Tutorial navigation available in the existing navigation bar.

## Home Assistant Player Bridge
- Reworked the Player panel host and iframe to use a constrained flex layout with a zero-minimum-height iframe.
- Removed the previous viewport-sized minimum heights that could overflow the panel and leave a gray lower region.
- Kept the GM panel and game-server URL behavior unchanged.

## Compatibility
- No campaign reset or data migration required.
- Preserve the existing `/app/data` directory and administrator token.

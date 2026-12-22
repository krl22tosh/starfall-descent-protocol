# STARFALL 6.1.0 — RTS battlefield and interface pass

## RTS simulation
- Fixed a zero-timestamp bug that could prevent the background AI and economy clocks from ever firing on new or older campaign saves.
- Hostile Choir and Syndicate fleets now receive active hunt/raid doctrines when older saves still contain passive guard orders.
- Removed the early-game Syndicate guard override.
- Increased hostile faction decision cadence from 10 seconds to 4 seconds (scaled by simulation speed). Enemy movement and combat are now observable much earlier.

## Captain UI
- Removed the End Turn-style control from the Player UI. It is now a non-interactive live simulation status indicator.
- Improved mobile map layout: the canvas receives a real, stable viewport instead of collapsing into an implicit grid row.
- Kept emergency recovery available as a fleet-state action, not an end-turn control.

## Home Assistant
- Player Bridge iframe now fills the available panel viewport rather than rendering at a partial/intrinsic height.
- Integration manifest version: 1.3.0.

## Upgrade safety
- Preserve the existing `/app/data` directory, campaign save, and administrator token.
- No campaign wipe or token rotation is required.

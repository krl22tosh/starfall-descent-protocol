# STARFALL 12.26.0 — Broadcast Shared Screen, Phone Command Deck, First Battle

Design intent (Karl, 2026-12-24): the UI felt cluttered; he envisioned
a Civilization 7 style look in space — map as hero, edge-hugging HUD —
keeping STARFALL's sci-fi identity. Shared TV screen most important,
phone control also very important; TV camera drifts with the action and
returns to the whole galaxy when nothing is happening. Karl also had
never been able to battle an enemy: an enemy ship would pop into
existence near his base, then pop away. Human-led, AI-assisted: Karl
set the direction and reviews/merges; implementation and playtesting
were done with AI assistance.

## Shared TV screen is a broadcast, not a control panel
- The galaxy fills the screen: the side-panel column is retired from
  `/tv` and `/browsertv` (panels' data still exists server-side; the
  couch screen no longer shouts every system at once).
- Slim top strip: cycle, captain chips with score and ready state,
  era, resources, and the doom/threat meter on the edge.
- Bottom lower-third narration + ticker; ticker entries fade out
  after ~11 seconds, so the ticker only speaks when something happens.
- Camera director: existing action focus (founding, battle, strikes)
  now feeds a director clock; after ~7 quiet seconds with no queued
  effects the camera eases back to the whole-galaxy view with a slow
  drift, exactly as Karl chose.
- Glowing territory borders, district buildings lighting their hexes,
  and city skylines scaling with tier/population were already in the
  renderer and now have the full screen to read from the couch.

## Phone is a controller first
- New command deck in the thumb zone above the tab bar: the advisor's
  single next action with its button, current research, and a
  NEXT IDLE button that cycles through units with movement left
  (standing orders are never nagged).
- Contact is one tap: the advisor card and deck show ⚔ ENGAGE, which
  sets the ENGAGE standing order on the nearest warship against the
  hostile — no hex hunting.
- Deep systems open as bottom sheets (one panel at a time); the
  resource strip scrolls horizontally; READY/END TURN is bigger and
  green. Nothing was deleted — systems were reorganized, and the
  12.25 early-game "WHEN YOU'RE READY" collapsing stays.

## Telegraphed probes — no more pop-in enemies
- The adaptive director used to spawn a corsair/spitter directly
  adjacent to the weakest capital. It now schedules an inbound probe:
  sensors warn 3 cycles out (log, banner, advisor countdown card),
  the probe warps in at the territory edge (≥4 sectors out, spawn
  effect), then flies in one sector per cycle until adjacent.

## Scripted first battle
- Every captain gets a first fight they can win: sensor warning at
  cycle 6 (First Voyage/quick: 5), two weak Frontier Raiders
  (20 hull, 5 attack, no shields) warp in at the territory edge
  around cycle 8 (quick: 7) and approach the capital.
- The advisor walks the captain through it: countdown card, then a
  contact card with a one-tap ENGAGE button. Defense Grid + one
  warship wins; the capital is never in a damage spiral.

## Validation
- New regression tests: telegraphing (warning, edge warp-in, approach,
  advisor ENGAGE card), ENGAGE damage through real turn resolution,
  no adjacent director spawn, broadcast/phone surface contracts.
- Full suite, boot, page checks, and a live socket playtest to the
  first battle are reported in the pull request.
- Not visually verified headlessly: exact couch readability of the
  broadcast layout and camera drift feel — Karl's TV test is the gate.

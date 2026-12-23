# STARFALL 12.20.0 — Frontier Grace Period

Design intent (Karl, 2026-12-23): a new captain should be able to found
their first colony and feel happy they have built a civilization that can
defend itself from the rest of the galaxy, instead of early pressure closing
in before they have found their feet. Human-led, AI-assisted: Karl set the
direction and reviews/merges; implementation and playtesting were done with
AI assistance.

## First colony (builds on the merged first-colony discount)
- First colony remains discounted to 120 credits / 25 alloys / 5 food
  (later colonies keep the full 200 / 40 / 10 cost).
- The first colony is now founded with a Defense Grid alongside its
  shipyard, so the capital has a turret and bombardment mitigation from
  cycle one of its existence.

## A quieter opening (~first ten cycles)
- Rival settlers survey their site but do not found before cycle 5
  (previously rival colonies appeared around cycle 2).
- Rival shipyards commission no warships before cycle 8, and a second
  rival settler is not commissioned before cycle 14 (previously cycle 7).
- Galactic threats awaken later: first threat emerges cycle 9 and turns
  active cycle 12 (previously emerging cycle 5, active cycle 8).
- The adaptive director sends no strike probe at a new capital until after
  cycle 10 (previously after cycle 5). Frontier Relief for a struggling
  captain is unchanged.

## Guidance
- The captain advisor's "Found your first settlement" advice now names the
  exact discounted cost, whether the captain can afford it now (or what is
  still missing), the nearest suitable system and its distance from the
  Settler Convoy, and the roughly ten quiet opening cycles.

## Compatibility
- Tuning and advisor text only; no save migration, protocol, or client
  changes. Existing campaigns keep their current threat schedule.

## Verification
- New regression coverage in `test/12-20-frontier-grace-period.test.js`
  (threat timing, rival founding delay, defensible capital, advisor
  guidance, director probe timing), plus updated rival-founding timing
  assertions in `test/upgrade.test.js`.
- Simulated 40-cycle campaigns (seed 20261223, both crew setups) validate
  early founding and no faults; see the pull request for numbers.

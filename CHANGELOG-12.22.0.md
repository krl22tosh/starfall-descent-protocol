# STARFALL 12.22.0 — Cities That Expand

Design intent (Karl, 2026-12-23): "Do the player cities expand over
time and what causes the expansion rate and if they don't expand they
definitely should" — plus every recommended fix from the 12.21
Leviathan-kill session. Human-led, AI-assisted: Karl set the
direction and reviews/merges; implementation and playtesting were
done with AI assistance.

## City expansion (Karl's question)
Cities did grow population, but tier-up was a manual button new and
scripted captains never pressed, so cities visibly never expanded.
Now expansion is automatic and legible:
- Population grows +1 per growth threshold (4, then +2 every 3 pop)
  when food stockpile is above 20 and the city is below its cap.
  Growth rate: 1/cycle base, +1 prosperity policy, +1 agriculture
  specialty, +1 biosphere, minus any growth penalty. Each new
  citizen consumes 10 food.
- Reaching population 3/5/7/9/10 automatically advances the city
  tier (Orbital Space Station → Planetary Colony → Planetary City →
  Metropolis → Megalopolis → Planetopia), expanding territory
  radius, district slots, population cap (+2/tier) and hull, with a
  log/banner announcement. The manual upgrade action still exists.
- The advisor now says why a city is not growing: food at/below 20,
  at population cap (build Habitat Arcology/Biosphere), or growth
  penalty — instead of a silent stall.

## Fixes from the Leviathan-kill session
- Settler pause loop: a resumed unit marks the special tile reviewed
  for itself and moves the same cycle, so it can never re-pause on
  the same hex forever. Settlers reach their founding site.
- Ascension reachable: Exotic Propulsion (`exoticdrive`) is now a
  real late-game tech (Ascension branch, 260 research, requires
  Descent Protocol + Void Navigation). Research it and complete
  three frontier discoveries to win by Technological Ascension.
- Objective text updates the moment the Leviathan dies, pointing at
  the Beyond/Ascension or the remaining victory paths.
- Economic Dominance can no longer pre-empt the finale: it unlocks
  only when the Leviathan is defeated, or 15 cycles after awakening
  if the crew cannot kill it, so games still end. The advisor and
  pacing panel warn as a captain approaches the gated thresholds.
- Leviathan: +35% hull, +20% shield, roar damage scales with phase
  (10/14/18). A maxed armada pays a price; a prepared fleet still
  kills it.
- Fleet upkeep steepened (`3×excess + excess²/8` credits,
  `ceil(excess/2)` alloys) and now exposed in public state
  (`fleetUpkeep` per player and in civ) for clients to display.
- Food matters: granary storage is 150 + 50/colony + 10/population;
  surplus above storage spoils at 25%/cycle. Feeding growing cities
  is the sink, not hoarding thousands.
- Patrol ships advance to the next leg when a waypoint is
  unreachable instead of sitting stuck.
- Server banner derives from package version (was stale 12.16.1).
- Public-state resources are rounded to whole numbers.

## Verification
- New `test/12-22-city-expansion-ascension.test.js`: auto pop/tier
  expansion, advisor growth explanations, settler special-tile
  resume, Exotic Propulsion + Ascension win, economic gate +
  objective update, upkeep exposure/steepening + food spoilage,
  patrol waypoint advance.
- Full suite and validation session are reported in the PR.

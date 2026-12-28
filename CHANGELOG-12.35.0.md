# STARFALL 12.35.0 — Civ VII Phase 7: The New World

Phase 7 of the Civ VII visual plan (§7 travel gates / §10 new
continents), stacked on Phase 6 (12.34.0 HUD & minimap). Karl merges;
this completes the Phase 1–7 stack. Karl tests phases 3–7 together on
projector + Shield + phone after the stack lands.

## What changed

- **Void Navigation is the Cartography moment.** Before it, captains
  may hug the rim shoals (cost 2) but the deep void — and therefore
  both distant galaxies — is closed. After it, survey/colony/support
  hulls cross at 2 move/hex, warships at 3 (Civ embark rules), ground
  units never enter deep void unembarked, and home/new-world fleets
  stay on their own continents.
- **Crossing expeditions, telegraphed end to end.** Stepping into deep
  void starts an expedition: departure banner + narration, a dotted
  arc (origin → current → destination, supply-coloured ring) on the
  TV galaxy view, universe view, minimap, and phone map/minimap,
  supply attrition each cycle in the dark (halved beside a tender /
  medevac / supply convoy, removed by Exotic Propulsion; it cripples
  to 1 hull but never kills — an expedition can always limp home),
  a mid-void event, and a landfall banner + chronicle entry.
- **The Verdant Reach** (galaxy 1, nebula-drowned, food/biosphere
  rich, alloys poor, precursor seed-vaults):
  - *The Mycelial Concord* spreads by seeding network nodes into
    unclaimed systems, gifts food while friendly, and remembers
    ecological harm permanently — first strike turns it hostile.
  - *Spore Corsairs* board and **infect** ships instead of destroying
    them; infected fleets drift toward the nebula and sicken each
    cycle. Counterplay is medical: PURGE SPORES beside a Research
    Lab / Planetary Biosphere colony or a medevac/medic unit.
  - *Mother of Gardens* terraforms systems she passes through into
    rich living worlds; provoked, she blooms over colonies.
    Counterplay: SHEPHERD her with a scout/survey ship (20 food
    pollen lure) instead of a DPS race.
- **The Ashen Crown** (galaxy 2, asteroid-riddled, alloys/crystals
  rich, food poor, precursor forge-rings):
  - *The Forge Clans* run an auction/bounty economy: lots (mercenary
    frigate, alloys, crystals) open every five cycles after landfall,
    FORGE BID escrows credits and refunds the outbid, winning raises
    your Clan credit rating, attacking them lowers it.
  - *Claimjumpers* steal infrastructure (extractors, structures,
    supply lines) from unguarded hexes and never fight fleets.
    Counterplay: patrol/garrison within 2 hexes, or a 120-credit
    FORGE BOUNTY the Clans always collect.
  - *The Kiln* eats asteroid belts and leaves alloy-rich slag
    systems, drawn to foundry colonies. LURE THE KILN (30 alloys)
    onto a belt, starve it away from industry, or kill it for +150
    alloys and a radiation storm where it died.
- **Dormant until contact.** Both continents seed at campaign start
  but simulate nothing — no movement, growth, or payload beyond the
  fogged smudge — until first landfall. Activation is a broadcast
  moment: first-contact banner, narration in a new voice (Concord
  murmur / Forge auctioneer), chronicle entry, comms line, codex
  unlocks (faction/raider/monster/mystery per continent), and advisor
  directives. The other continent stays dormant.
- **Advisor landfall directives** name exact counterplay: research
  Void Navigation → launch a crossing → supply management → found a
  New World colony → purge/shepherd/bid/bounty/lure cards when those
  threats are live. Phone ship sheet gains PURGE SPORES, SHEPHERD,
  FORGE BID, FORGE BOUNTY, and LURE THE KILN actions (server
  validates every one).
- **New silhouettes via the Phase 5 system**: tendril Concord, pod
  Corsairs, bloom Mother, anvil Forge, hook Claimjumpers, furnace
  Kiln — six distinct body plans, faction grammar, banner glyphs,
  LOD pips; grove/node and anvil-forge stronghold art on TV;
  spore-infection growth ring on TV + phone.
- **Canonical continents**: galaxy 1 is always the Verdant Reach
  (teal-green, nebula-drowned), galaxy 2 always the Ashen Crown
  (amber-rust, asteroid-riddled); shape/phase still vary by seed.

## Compatibility

- Old single-galaxy saves (pre-12.30) load with an inert
  `{multi:false}` record — no content carved in, no rules changed.
- Phase 2–6 multi-galaxy saves seed dormant continents on upgrade,
  away from explored hexes, with canonical names applied; a galaxy
  already explored activates immediately. Seeding is idempotent.
- Home-galaxy Leviathan/doom pacing and victory gates unchanged.
  Crossing is possible mid-game (Void Navigation) and comfortable
  late (tenders/Exotic Propulsion); balance numbers are first-pass
  for Karl's playtest.

## Validation

- New `test/12-35-0-civ7-phase7-new-world.test.js`: canonical
  continents + dormancy/fog, gate costs per class, full crossing arc
  (departure/arc/attrition floor/mid-void/landfall/first contact/
  chronicle/codex), Verdant seeding/infection/purge/Mother/shepherd/
  ecological memory, Ashen auction/bounty/theft/patrol/Kiln
  eat/lure/radiation, advisor directives, silhouette families,
  TV/phone wiring, old-save behaviour, version tracking.
- Full suite, boot check, and parse checks reported in the PR.
  Couch readability and the full crossing arc on projector/Shield/
  phone are Karl's device test after the stack merges.

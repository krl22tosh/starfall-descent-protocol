# STARFALL 12.24.0 — The Leviathan Does Not Feed

Design intent (Karl, 2026-12-23): "Open the 12.24 nemesis and
concentration PR" — the fixes recommended after the 12.23 replay, where
the victory gate held perfectly but the Leviathan won the battle: torn
to 307 hull by turn 50, its devouring strikes killed 12 warships and
every kill fed the nemesis system (+40% max hull/+30% heal, then
+15%/+25% per rank), growing it from 814 to 1,508 max hull and healing
it back to 1,261. The crew won by outlasting it, not by killing it.
Human-led, AI-assisted: Karl set the direction and reviews/merges;
implementation and playtesting were done with AI assistance.

## Nemesis exemption — the boss does not grow by feeding
- `makeNemesis` now returns immediately for the Leviathan and any
  doom/boss entity (spawned Leviathan is explicitly flagged
  `doom`/`boss`). Kills no longer buff or heal it: hull and max hull
  are exactly what the fight makes them.
- Ordinary enemies still rise as nemeses with the same buffs, names,
  taunts and bounties. The nemesis system was built for named hostile
  commanders, not the apex predator.

## Fleet concentration — attack orders do not pause
- New ENGAGE standing order (unit command dock: "ENGAGE SELECTED HEX",
  or `unitOrder` with `order:'engage'` and a `targetId`): the unit
  closes with its target every cycle and attacks when in range,
  never pausing for hostile contact or discovery. The captain already
  gave the order. If the target dies, the order clears and the unit
  stands by.
- A path order whose destination is a hostile's hex (or issued with
  `engage:true`) carries attack intent and likewise does not pause
  for hostile contact on approach.
- Travel and explore orders still pause for contact/discovery, paused
  routes still auto-resume after two cycles (preserving engage
  intent), and auto-explore/fortify/alert/patrol are unchanged. In the
  12.23 replay ~120 warships produced only 56 attacks in 15 turns
  because approach routes kept pausing; that bottleneck is gone.

## Leviathan tuning check — strikes unchanged, on evidence
- With nemesis feeding removed, simulated fights (2,000 trials each):
  a prepared 24-ship task force (destroyers/cruisers/missile
  frigates/dreadnoughts) kills the 814-hull Leviathan in ~3.5 cycles
  losing ~5 ships (p90: 8); a 36-ship in-range armada loses ~8.5;
  a 24-ship light gunboat/frigate swarm wipes — feeding it light
  hulls is still a mistake, it just no longer heals it. Devouring
  strikes (2×32 / 3×42 / 4×52 by phase) and roar (10/14/18, radius
  3) are therefore unchanged: costly, winnable, not trivial.

## Victory precedence — Ascension is the earned ending
- Deliberate order when several victories are ready at gate-lift:
  Technological Ascension first, then Military Conquest, Economic
  Dominance, Diplomatic Unity. In the 12.23 replay Ascension and
  Economic were both ready at turn 60 and Economic fired, stealing
  the ending the crew had built toward. The 12.23 gate itself is
  unchanged: no victory before the doom resolves.

## Fleet upkeep steepened again
- In the 12.23 replay fleets ran 28–34 against allowances of 22–29
  and excess cost only 22–54 credits/cycle against thousands in
  income. Excess now costs credits 12e + e², alloys 2e + e²/10,
  crystals e/2 + e²/50: 5 over = 85cr/13al/4crys per cycle,
  10 over = 220/30/7, 20 over = 640/80/18.
- Inside allowance stays free: ~25–29 warships for a developed
  four-colony civilization, ~7 for a new captain — a Leviathan task
  force is sustainable, an armada bleeds. `fleetUpkeep` public state
  and the advisor card quote the exact numbers.

## Tests
New `test/12-24-nemesis-concentration-precedence.test.js` (6 tests):
Leviathan gains no nemesis buff/heal over 12 kills while ordinary
enemies still do; engage order closes and attacks without pausing;
travel path still pauses while path-to-hostile carries attack intent;
Ascension beats Economic with both ready and the gate still holds;
upkeep exact values (5 over = 85/13/4, 25-ship task force free);
prepared 24-ship force kills the Leviathan across 40 trials with
meaningful but non-wipe losses and max hull never growing.

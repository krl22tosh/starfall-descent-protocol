# STARFALL 12.23.0 — No Victory Skips the Finale

Design intent (Karl, 2026-12-23): "Open the 12.23 pacing and armada
PR" — the fixes recommended after the 12.22 replay, where a research
crew won by Technological Ascension on turn 42, three cycles before
the Leviathan woke, and ~180 warships killed the tougher Leviathan in
four turns without losing a ship. Human-led, AI-assisted: Karl set
the direction and reviews/merges; implementation and playtesting were
done with AI assistance.

## Victory pacing — every path gated
- No victory can pre-empt the finale. Military Conquest, Economic
  Dominance, Technological Ascension, Diplomatic Unity and legacy
  Civilization Supremacy are all gated until the doom resolves: the
  Leviathan defeated, or 15 cycles after awakening if the crew cannot
  kill it, so games still conclude. (12.22 gated only Economic.)
- The advisor explains the gate as story: "Technological Ascension is
  ready — the Leviathan must fall first", with the awakening cycle and
  the 15-cycle outlast rule. The victory-path panel marks every path
  "Gated until the Leviathan falls" while the gate is closed.

## Fleet upkeep that binds
- In the 12.22 replay captains fielded 38–52 warships against
  allowances of 38–44 and paid ~10–60 credits/cycle against thousands
  in income. Upkeep registered; it never restrained.
- Allowance grows slower: 4 + 3/colony + population/3. A developed
  four-colony civilization supports ~25–29 warships free — a full
  Leviathan task force. A 20-ship task force pays nothing.
- Excess cost is quadratic across three resources
  (credits 6·excess + excess²/2, alloys excess + excess²/20,
  crystals excess/4): 5 over ≈ 42cr/7al/2crys per cycle, 10 over
  ≈ 110/15/3, 20 over ≈ 320/40/5. A 45-ship armada bleeds.
- `fleetUpkeep` in public state now includes crystals and stays exact;
  the advisor card quotes the real numbers.

## The Leviathan fights back
- The roar now reaches radius 3 (standoff attackers included) for
  10/14/18 damage by phase, shields absorbing half. Before: radius 2,
  10/14/18, and it never visibly cost a ship.
- New targeted devouring strikes each cycle on the weakest warships in
  range: 2 strikes of 32 in phase 1, 3 of 42 in phase 2, 4 of 52 in
  phase 3. A massed armada still wins, but pays hulls; a smaller
  prepared fleet of heavier ships can win with losses.

## Faction cities expand
- Faction colonies use the same population cap (5 +2 capital +3
  housing +2 biosphere +2/tier), the same growth threshold, citizens
  eat 10 food, and tier auto-advances at population 3/5/7/9/10 with
  territory and hull scaling. Before, faction capitals sat at pop 10
  over a cap of 7, tier 1 forever, while player capitals became
  Planetopias. Factions remain beatable — their fleets are unchanged.

## Tests
New `test/12-23-victory-pacing-upkeep-leviathan.test.js` (6 tests):
Ascension blocked at turn 42 and inside the gate window, advisor
gate card, victory after the kill, unlock at doom+15, Economic
Dominance verified with score above threshold (blocked pre-kill,
wins post-kill), 45-ship upkeep bleeds while a 20-ship task force is
free, Leviathan return fire damages the formation and kills ships in
phase 3, faction capital tiers up within its cap.

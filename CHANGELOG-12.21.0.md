# STARFALL 12.21.0 — Threats That Threaten

Design intent (Karl, 2026-12-23): fix everything the 50-turn 12.20 play
session exposed, and make standing orders truly standing — "if a unit is
set to auto explore fortify alert or patrol it should continue to do that
and it shouldn't prompt the player to continue every turn telling it to
do that. That's the whole point." Human-led, AI-assisted: Karl set the
direction and reviews/merges; implementation and playtesting were done
with AI assistance.

## Boot fix (urgent)
- `expansion.js` was missing the closing brace of its explorer loop
  (deleted in PR #13), so the server would not start from main at all.
  Restored; a regression test now parse-checks every server module and
  runs `Expansion.tick`.

## Mid-game threats actually threaten
- Active/critical/cataclysmic galactic threats now strike one colony
  every four cycles (staggered per threat) for 8/14/22 hull. A Defense
  Grid halves the damage, shield buildings cut it further, garrisons
  and friendly warships within two hexes reduce it up to 8 more.
  Hull floors at 1 — threats maul undefended expansions, they do not
  silently delete a capital; the Leviathan remains the executioner.
  The 12.20 grace period is untouched: nothing strikes before a threat
  turns active (first possible strike cycle 12).

## Fleet upkeep
- Warships beyond a free allowance (6 + 4 per colony + half total
  population) cost escalating credits (`2×excess + excess²/20`) and
  alloys (`ceil(excess/3)`) per cycle. A 72-ship armada is now a budget
  decision; a Leviathan task force still fits a developed allowance.
  The advisor surfaces the pressure with exact numbers.

## Standing orders persist (Karl's requirement)
- Auto-explore, fortify, alert, and patrol continue every cycle without
  prompting the player to re-issue them. The advisor's movement nag and
  end-of-turn readiness no longer count standing-order units as idle.
- Interruptions no longer silently cancel an order: path orders pause
  for a special discovery or hostile contact and auto-resume after two
  cycles (previously the route was abandoned — a paused settler never
  founded). Auto-explorers likewise resume after a two-cycle review
  window. An explicit STOP/recall always wins over auto-resume.
- The advisor flags a paused route once, with when it resumes.

## Smaller fixes
- Colony hull is clamped to its maximum (faction capitals showed
  210/120).
- Advisor food warning fires earlier (before the stockpile bites, and
  when no farm/biosphere exists), and the galactic-threat advice now
  explains strikes and how to blunt them.

## Verification
- New `test/12-21-boot-threats-upkeep-settlers.test.js` covers the boot
  fix, threat strikes defended vs undefended, upkeep, settler/explorer
  resume, standing-order persistence, recall-wins, and hull clamp.
- Full suite and a live validation session are reported in the PR.

# STARFALL 12.38.0 — Turret buildings + Civ-style combat

Karl's batch C (2026-12-28). Server-authoritative; the preview the phone
shows is computed by the same `combat.js` model the server resolves with.

## Turret-type buildings fight as immobile units

- Defense Grid, Orbital Battery, Heavy Defense Turret, Flak Battery,
  Anti-Capital Cannon, Command Fortress, Counter-Cloak Scanner and
  Military Bunker each have their own **range, attack, HP pool, XP and
  kills** (e.g. Defense Grid range 2 / attack 8 / 60 HP; Anti-Capital
  range 4 / attack 22 / 90 HP). Level scaling: +15% attack, +25% HP,
  +1 range at levels 3 and 5. Aegis Grid: turrets hit 50% harder.
- **Every** operational turret fires once per cycle at a hostile in
  range — previously only the single best gun per player city fired,
  rival-faction cities never fired, and damage could be fractional.
  Frontier-structure turrets and Defense Engineer platforms use the
  same rules.
- **Targeting doctrine** per city (City Planner): weakest / strongest /
  nearest / capital, server-validated (`setTurretTargeting`). Flak
  prefers light/fast hulls (+50%, weak vs capitals); anti-capital guns
  prefer capital hulls (+50%, weak vs light ships). Counter-cloak
  scanners reveal and fire on cloaked fleets.
- Turrets can be **attacked directly** (`attack` kind `turret`); at
  0 HP a turret goes OFFLINE and repairs +8 HP per quiet cycle.
  Bombarding a city also chews its strongest turret (walls first), and
  a surviving city **answers with a turret counter-strike**.
- Combat log names the gun, strength vs defense and damage; turret
  promotions (+1 attack per rank) are logged. Advisor warns on offline
  / damaged turrets, turret coverage and cities with no turret (exact
  Defense Grid cost). Distinct silhouettes per turret type on phone
  and TV, HP bars when damaged, tracking lines to targets in range.

## Civ-style combat overhaul

- **Strength model**: attack strength vs defense strength drives a
  damage multiplier (equal = ×1, ±10 ≈ ±30%, clamped). The phone
  preview shows both strengths with their parts, hit %, expected and
  range damage, counterattack expectation and a verdict
  (FAVORED / EVEN FIGHT / RISKY / …) before ATTACK is pressed —
  server-computed in `publicState.combatPreviews`, never client math.
- **Melee vs ranged vs siege vs support**: ranged caught in melee
  defends and counters weakly; melee cannot counter ranged fire from
  2+ hexes; ranged damage to cities is blunted by walls (−25%),
  siege does +50% to cities/turrets.
- **Terrain defends**: asteroid +4, nebula +3, system/beacon +2,
  hazards −2, defense platforms and city districts add cover.
- **Flanking** (allies beside the target, +2 each, cap +6) and
  **support** (allies beside the attacker, support/command count
  double, cap +4). Wounded units fight weaker.
- **Fortify** is a real, persistent defense bonus (+4, fortified camp
  +10) — and the camp no longer silently wipes every cycle; moving
  breaks it.
- **City defense strength** from population, tier, capital, walls,
  shields and operational turrets; shown in the planner and preview.
  Enemy bombardment resolves against it (no more stacked hidden
  multipliers), and the city counter-strikes.
- **Unit XP & promotions**: fighting earns XP (hit 2, kill +6, survive
  1); at rank thresholds the captain chooses a permanent promotion in
  UNIT COMMAND (Shock Assault, Bulwark, Flanking Doctrine, Volley
  Fire, Marksman, Siegeworks, Field Repairs, Veteran Crew —
  class-gated, server-validated `choosePromotion`). Turrets and
  strongholds rank up automatically. Tactical battle gains flanking
  and XP sync.
- Rival-player attacks now draw a counterattack like any other fight.

## Notes

- Based on main at 12.37.0; **rebase after the 12.37.1 PR merges**
  (avoid `androidtv` MainActivity — untouched here; only version
  metadata in both `build.gradle` files).
- Old saves upgrade in place: turret HP/XP pools, unit XP/promotions
  and targeting doctrine default safely.

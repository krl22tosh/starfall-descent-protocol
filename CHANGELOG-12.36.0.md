# STARFALL 12.36.0 — Civ VII Phases 4–7 relanded + Christmas playtest fixes

Karl, 2026-12-25: "I want you to do everything right now."

## Why buildings looked plain and samey

Phases 4–7 (PRs #41 12.32 city sprawl, #42 12.33 unit silhouettes,
#43 12.34 HUD/minimap, #44 12.35 The New World) each merged into the
previous stacked feature branch, never into main. Main stayed at
12.31.1 — no city sprawl, no district silhouettes, no minimap. If your
server is still on 12.31.1 or older, plain/samey buildings are exactly
what that build draws. This release relands all four phases onto main
in one PR, keeping the 12.31.1 captain-down crash fix and TV
label-transform fix (verified, regression-tested).

After updating your server to 12.36.0 you should see: cities sprawling
onto neighbouring hexes as tier rises (station ring → dome cluster →
orbital rings → Planetopia jewel), a minimap + edge HUD on the TV,
distinct unit silhouettes/banners, the New World continents — and
buildings readable by **shape, not just colour**: needle spire
(science), triple stacks (industry), squat wide dome (food/habitat),
broad gantry frame (shipyard/trade), low turret bunker (defense),
twin civic towers, stepped archive, tilted ring. Height and footprint
both differ per family; colour is secondary.

One real gap found and fixed in the reland: the first city's Shipyard
and Defense Grid (and anything built via the direct build action) had
no district hex, so early cities rendered as core + generic filler
only. Every building now gets a real district hex
(`ensureBuildingSites`, backfilled for existing saves), so the gantry
and turret silhouettes show from the first settlement. District
drawing is baked into the static layer; Shield stays HIGH/diorama,
projector stays MEDIUM/flat.

## Christmas playtest majors fixed

- **TV cosmos fetch**: the 12.31.1-era bug (throttle assignments inside
  a comment, `/api/universe` on every state emit) was already fixed by
  Phase 6's lazy deck-view fetch; regression test pins it.
- **TV stale-state rewind**: socket + 5s REST poll dual path had no
  monotonic guard, so a stale poll could rewind state and replay FX.
  State now carries `epoch` + `stateSeq`; same-epoch older state is
  dropped, new-game epoch always accepted.
- **Desktop NVIDIA ≠ Shield**: device profile ran the Shield regex
  before the browser check, so any NVIDIA desktop got the Shield
  diorama profile. Native TV app check first; desktop = browser/flat,
  real Shield = HIGH/diorama, projector = lean.
- **First-colony price**: engine charges 120cr/25al/5food for the
  first settlement (advisor quoted it correctly); the phone FOUND
  SETTLEMENT gate demanded the later-colony 200/40/10. One true price
  now everywhere; later colonies keep 200/40/10.
- **browsertv quality chip**: display panel/chip exist (Phase 6), but
  G/P/T/M changed settings invisibly with the panel closed. Those keys
  now flash the panel with the live chip (profile, graphics, FPS, DPR,
  layers, DETAIL, palette, text, view) for ~2.6s.
- **TV "YOUR CITIES"** listed every colony including rivals. Deck now
  scopes to Concord captains' cities, labelled CONCORD CITIES, owner
  named per city.
- **ENGAGE pin loop**: standing ENGAGE on a non-war faction flagship
  retried forever. It now auto-clears with a log line + banner
  ("ENGAGE CLEARED: target not at war. Standing by.").
- **Stale labels**: Tap READY → END TURN, TURN → CYCLE in the TV deck,
  3.3/12.7 version badges removed, "CIRCLES YOUR COLONIES" headline
  only when player colonies exist.

## Victory gating (design call, Karl's intent)

Economic Dominance fired at exactly turn 60 with the Leviathan alive
in three playtest campaigns: the 12.23 gate released 15 cycles after
awakening, and standard awakening is turn 45 — 45+15=60. Karl's
intent: build a civilization that can defend itself; the Leviathan is
the threat. **All victories (economic, military, ascension,
diplomatic, legacy supremacy) are now gated on the Leviathan actually
being defeated — no time-based release.** Trade-off, deliberate: a
crew that cannot kill it must keep fighting or fall; the game no
longer ends around it. Advisor and victory-path wording updated.

## Verification

- Regression tests: `test/12-36-0-reland-playtest-fixes.test.js`
  (13 tests) + updated 12.23 gate test with reasoning.
- Full suite, parse-checks, boot smoke and socket replay results are
  in the PR description.
- Still Karl's couch/device test: Shield/projector readability and
  FPS, phone feel. Headless checks cannot prove those.

Version 12.36.0 / versionCode 12360, server + both apps. Karl merges.

## Known issue noted, not fixed here

- Late-game freeze (playtest campaigns 10/12-14, seed 31337
  deterministic): battles frozen turns 21–51 while hostiles grow and
  colonies sit static — fleets out of range / non-war targets, empires
  frozen rather than crashed. Needs its own investigation; not
  introduced by this reland.
- Leviathan kill still unproven in playtest (damage landed in replay,
  no kill yet).

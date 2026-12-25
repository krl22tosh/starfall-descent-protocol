# STARFALL 12.31.1 — Crash + TV Label Fix

Two showstoppers from the 2026-12-24 playtest of 12.31.0, fixed. No
gameplay or visual-direction changes; Phase 3 terrain is untouched.

## Server crash: captain ship down killed the whole game
- **Cause:** `publicState` in `engine.js` read `fleetOf(g, p).id` and
  `.hp` unguarded. `fleetOf` returns `undefined` when a captain has no
  living, unembarked fleet, so one captain losing their last ship threw
  `TypeError: Cannot read properties of undefined (reading 'id')` during
  the state emit and took the server down for everyone (~cycle 64 of a
  4-captain quick-mode campaign).
- **Fix:** `fleetId: f ? f.id : null`, `down: !f || f.hp <= 0`. Clients
  already handle this shape (TV/phone crew rows fall back to hp 0 and
  show DOWN; fleet lookup by null id simply finds nothing), so a downed
  captain stays in the game and can revive at the capital as designed.
- **Same bug, second site:** `aiContext` in `turn.js` dereferenced the
  fleet the same way; now reports `hp: 0, down: true` with null position.
- `act(..., 'respawn')` with no surviving fleet now fails with a clear
  message instead of a TypeError.

## TV labels overlapping: black-hole comment ate `ctx.restore()`
- **Cause:** in 12.31.0 the black-hole accretion-disc line ended with a
  trailing comment that swallowed the rest of the line — the disc
  for-loop **and** `ctx.restore()`. Every black-hole tile therefore left
  the stage transform rotated and squashed, cumulatively, so labels
  drawn later landed skewed on top of each other (`ANN · SETTLE?` over
  UMBRA II / FATHOM II / ICARUS 7) and the whole shared view distorted.
  The label manager itself was fine; it was measuring against a
  transform the canvas no longer had.
- **Fix:** comment moved to its own lines; loop and restore execute.
  The disc now actually draws its rings, and the stage transform is
  restored after every hole.

## Tests
- New `test/12-31-1-crash-label-fix.test.js`: publicState + aiContext
  with no living fleet, clean respawn failure, black-hole restore
  regression, version tracking.
- The previously failing `12.16.1 labels never overlap` test passes
  again with the transform restored.

Version 12.31.1 / versionCode 12311 across server and both apps; merging
triggers fresh GitHub-compiled APK artifacts.

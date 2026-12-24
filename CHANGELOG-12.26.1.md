# STARFALL 12.26.1 — Shared-View Sound + Sharpness Fix

Fixes Karl's report on the 12.26 shared screen: "the music and voice game
narration no longer play, the shared view feels and looks blurry."

## Sound

- Removing the blocking audio gate (12.24.1) also removed the only visible
  way to unlock audio: the TV page still waited for a remote/touch/click
  gesture on the TV itself, with no on-screen hint, so playing from a phone
  meant silence forever and queued narration lines were silently dropped.
- A small non-blocking corner pill — "🔊 Press OK / tap for sound" — now
  shows on `/`, `/tv`, and `/browsertv` until sound is unlocked. The map
  stays fully visible and playable behind it; any remote key, tap, or click
  unlocks, and the queued narration then speaks instead of being lost. The
  pill is hidden from the Galactic Network broadcast capture.
- Unlock now only completes once the AudioContext is actually `running`
  (previously `unlocked` flipped before `SFX.unlock()` succeeded and no
  later gesture ever retried a suspended context).

## Sharpness

- The terrain layer is now re-rendered at the camera's own zoom at **any**
  zoom. The old "settled and zoom > 1.25" gate meant the home view never
  sharpened and the 12.26 slow drift rarely settled, so the baked map was
  always stretched under the camera — the blur Karl saw. Between throttled
  rebuilds the layer is drawn with the exact residual transform for the
  camera's drift, so it stays crisp while drifting.
- DPR budgets raised: HIGH now allows native DPR 2 at 1080p CSS (8.3M
  backing pixels; the old 4.2M cap rendered a 4K TV at ~1.42× and
  upscaled). Resolution floor is 1.0 at every quality level; adaptive
  quality sheds glow/particles first. The space backdrop cap rises from
  0.9× to 1.0×.
- Fixed a 12.26 comment bug in `onState` that swallowed the
  `vis = new Set(S.vis)` assignment, leaving fog over every explored tile.

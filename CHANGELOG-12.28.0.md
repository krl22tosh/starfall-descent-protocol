# STARFALL 12.28.0 — Couch Polish: Broadcast Fix, Real Mini-Games, TV Perf

Karl's couch test (2026-12-24): "these mini games are stupid… the
android TV app feels lagging and still blurry and blocky", then "Keep
mini games but make them actual games not just buttons to press also
the direct cast TV channel is blank still."

## Broadcast / DirectCast channel no longer blank
- Broadcast mode (`/browsertv?broadcast=1`) was hiding the top HUD bar
  and narration/ticker footer and showing an empty view-deck bar —
  dark screen, blue bar, LIVE bug. Now the broadcast picture is the
  galaxy + top HUD + narration/ticker (like `/tv` minus interactive
  chrome); the view deck and side panels are hidden in broadcast.
- No game state / no captains yet shows a proper standby slate
  ("THE REACH AWAITS · STANDBY — AWAITING CAPTAINS") instead of blank.
- An unpopulated view deck never renders as an empty bar anywhere.

## Surge mini-games are actual games
- Three reusable canvas mechanics (`public/minigames.js`) replace the
  press-the-called-button sequence on the phone:
  - **Needle timing** (Reactor Meltdown, Weapons Calibration): tap when
    the sweeping needle is inside the glowing zone; zone shrinks and
    sweep speeds up per hit.
  - **Lane dodge** (Asteroid Navigation, Boarding Action): steer
    between 3 lanes, dodge hazards; each cleared hazard scores,
    collisions log errors.
  - **Signal tuning** (Precursor Decryption, Emergency Repair): drag
    the dial to match the drifting wave and hold the lock.
- Server contract unchanged: progress/per/errors, need = 10, 18s,
  team rewards, TV overlay progress. Performance drives hit/miss
  beats through the existing choose path. Leviathan strategy vote
  unchanged. Touch + mouse + keyboard, no external assets.

## TV app lag / blur / blocky
- The 3D overlay (dims the crisp 2D map to 42%, blocky hex prisms,
  whole-mesh rebuild every 32ms) now **defaults to 2D in the Android
  TV app** unless explicitly toggled on; toggle still works everywhere.
- TV app starts at **MEDIUM** quality in auto (adaptive can climb).
- Quality now gates the expensive layers: LOW stops the spacefx
  backdrop shader and 3D mesh rebuilds, MEDIUM slows 3D rebuilds to
  100ms, crisp-layer rebuild throttle is 1.0s/0.8s/0.35s by level.
- Static map layer reuses pooled canvases (no fullscreen allocation
  per rebuild — GC churn on the 1GB projector); offscreen glow is
  quality-choked like the main canvas; territory border glow reduced.
- Hidden side-column panels are no longer rebuilt every state emit,
  and the cosmos fetch is skipped when the side column is hidden.

## Versions
- Server + Android phone + Android TV: 12.28.0 (versionCode 12280).
  Merging triggers fresh GitHub-compiled APK artifacts.

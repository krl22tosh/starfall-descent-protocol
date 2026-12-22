# STARFALL 12.16.1 — Readable Map, Nearest Sites

Built on your 12.16.0 (Clear Galaxy Orders). Android sources and the compiled APKs are **unchanged** (still 12.14.0): every change here is in the server and the web clients the apps load.

## Verified from 12.16.0, and what I found
- Fixed in 12.16.0 and confirmed: every unoccupied star system can be settled (no terraforming wall), direct unit selection, "FOUND SETTLEMENT" wording on the main button.
- **The TV could show no names at all.** 12.16.0 hid text unless the hex size was at least 42 px. On a real TV the hex size is about 3-7 px (it is the whole 120x72 galaxy fitted to the screen) and zooming does not change it, so unit, city and system names could never appear, even zoomed in.
- **The TV was blurry for two reasons.** The canvas was capped at 1.5x resolution although Android TV WebViews usually report 2x, and the terrain was a single bitmap stretched whenever the camera zoomed.
- **The phone highlighted every eligible system on the map** instead of the closest ones.
- **The "second option" was a mislabeled ability.** The Settler captain class had an ability named "Found Colony" that actually repairs nearby ships. It is now "Field Repairs".

## TV
- **Frames the crew, not the galaxy.** The camera shows where players have cities and ships at a readable scale (hexes 15-38 px). If the crew is too spread out to read on one screen it tours each captain's capital or flagship every 12 seconds. **FULL MAP** is one tap or the **M** key away (settings gear).
- **Sharp terrain.** Once the camera settles, the visible terrain is redrawn at the current zoom instead of stretching a bitmap.
- **Native resolution.** The canvas now renders at the device pixel ratio within a pixel budget (about 2.7M, 1.9M or 1.1M pixels for HIGH, MEDIUM and LOW graphics), so a 960x540 @2x WebView draws 1920x1080.
- **Labels that do not collide.** Every name goes through a priority-and-collision manager at a constant 9-12 px on screen: capital owner names first, then threats, cities, strongholds, captains' ships, system names, build progress and resource tags. Overlaps are dropped, not stacked. The whole-galaxy view shows only a few priority labels.
- **Stroke widths** stay sane at high zoom (they no longer scale to fat lines).
- **Settlement hints on the shared screen:** each captain's closest founding site pulses in their colour with "NAME · SETTLE?".

## Phone
- **Closest sites only.** A selected Settler Convoy highlights the 6 nearest founding sites (numbered, nearest has a dashed route and brighter marker), ranked by real travel cost. The unit panel lists the top 3 with cycles-to-arrive and one-tap GO.
- **One-tap unit chips** (Captain, Commander, Settler, with movement left) replace the dropdown as the primary way to switch units.
- One name for the action everywhere: **FOUND SETTLEMENT**.

## Server
- `settleSites` in every player's state: nearest sites per Settler Convoy, using exactly the same rules as the founding action (a test founds a settlement on each listed site). Cached per cycle and invalidated when territory or units change.
- Telemetry now reports the real package version.

## Tests (and two stale ones corrected)
- 12.16.0 shipped with two failing legacy tests: the Academy research test still expected the passive science bonus 12.16.0 removed, and a 7.2 test relied on an undefined deployment hex that the one-unit-per-hex rule now rejects. Both are fixed.
- Four older tests that pinned exact source text I changed were updated to test behaviour.
- New: a harness that runs the real `tv.js` against a recording canvas with real game state, asserting no exceptions, native resolution, framing, no overlapping labels, readable label size, sharp-terrain redraws, bounded stroke widths, touring and settle markers.

## Not verified
Nothing here has been seen on a real TV or phone. The harness measures where text and layers are drawn, but legibility, colour and animation feel need your eyes. Font sizes (9-12 px) and the 15-38 px hex target are reasoned defaults: if text is too small or too crowded on your TV, tell me what you see.

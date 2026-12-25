# STARFALL 12.28.1 — TV Map Fix + Phone Combat Feedback

Karl's reports (2026-12-24 evening): TV galaxy invisible (HUD/ticker/narration
alive, map gone, cycle 21) after 12.28.0; engaging an enemy showed on the
shared screen but nothing happened in the phone personal view.

## TV galaxy invisible — root cause

`buildBackground()` only ran when spacefx was not ready, but `spacefx.js`
sets `ready = true` synchronously, so the bg/star/vignette layers stayed
`null` forever. Before 12.28.0 that threw at the vignette draw — after the
map, silently killing banners and the 3D overlay init. 12.28.0 LOW quality
disables spacefx, moving the null `drawImage` before the map draw. The TV
app starts at MEDIUM and adaptive quality drops to LOW under load, so the
galaxy vanished while DOM HUD kept updating.

Fix: layout always ensures the background layers exist; backdrop/vignette
draws are null-guarded; a frame watchdog catches any mid-frame throw, logs
once, rebuilds layers, restores stage opacity, and keeps rendering — a
frame error can never again leave HUD with no galaxy.

## Phone combat feedback

`play.js` ignored server `attack`/`destroy` fx (only a sound for big kills).
Personal view now renders: animated beam (static when FX off / reduced
motion), hit flash + ring, damage float with crit and remaining HP, MISS,
kill explosion with DESTROYED label, heal/hazard floats, laser/cannon/boom
sounds, vibration + toast when your ship is hit or your attack lands.

## Validation

New `test/12-28-1-tv-map-phone-combat.test.js` boots the real TV renderer
headlessly with a live game state at LOW quality + StarfallNative and
asserts the map layers draw without throwing. Full suite, boot routes, and
parse checks in the PR. Karl's device test: Shield/projector map visible
and staying visible; phone engage shows beam + damage + HP drop.

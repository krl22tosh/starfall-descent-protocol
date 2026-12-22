# STARFALL 10.13.0 — Interface & Audio Reliability Rework

## Browser command bridge
- Reworked the bridge into distinct fleet, map and orders work zones with consistent rounded panels, stronger contrast and clearer spacing.
- Prevented the location-action menu and persistent unit-command dock from occupying the same map area.
- Standardized the map overlay stack, touch targets, sheet scrolling and modal z-order.
- Preserved the browser desktop layout while giving narrow browser windows a dedicated map-first drawer layout.

## Android command app
- Removed the nested player iframe from `/app`; the app now opens the player console directly at `/play?surface=app`.
- Added a dedicated app surface with safe-area-aware full-screen map, thumb-friendly controls, independent drawers and compact command dock.
- Avoided iframe sizing and audio-focus issues caused by embedding the player page inside another document.

## Android TV
- Kept the shared-screen TV theatre separate from the player command interface.
- Added a 16:9-focused TV layout with responsive side panels, readable narration subtitles and a clear audio activation prompt.

## Narration and sound
- Restored voice narration as the default even when older settings files had persisted voice-off / TTS-off values.
- Narration waits for an explicit remote/touch/click activation rather than being silently discarded by browser autoplay restrictions.
- The latest current narration is queued when the TV connects, followed by new narration beats.
- Removed unnecessary speech cancellation between queued lines and added a longer speech watchdog.
- Reset the WebAudio music scheduler after suspended-tab resumes to prevent stale audio events playing in bursts.

## Compatibility
- No campaign-save schema changes.
- No `.env`, campaign save or Home Assistant configuration is included in this release.

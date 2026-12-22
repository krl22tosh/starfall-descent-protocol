# STARFALL 12.8.1 — Code audit, tactical-combat repair and rebuilt Android apps

## Game fixes
- **Tactical combat crash:** when a hostile ship destroyed a player ship during return fire, `battle.js` referenced an undefined variable (`pid`), throwing a `ReferenceError` and aborting the round. Return fire now downs the fleet correctly.
- **Stuck battles:** if return fire or a hazard destroyed the last crew ship (or the last hostile), the encounter stayed `active` forever and nobody could issue a command. The round now ends immediately in defeat or victory.
- Removed unreachable code left behind when mobile and manual mining were retired (`engine.js`, the legacy city sheet in `public/play.js`) and four duplicate object keys (`engine.js`, `server.js`, `living_frontier.js`).
- New regression tests: `test/12-8-1-hostile-return-fire.test.js` (the old code fails it with a `ReferenceError`).

## Android phone app
- Destroys its WebView when you leave the game screen or hit a connection error (previously leaked, and Back could act on a dead view).
- Pauses and resumes the WebView with the activity.
- Added a launcher icon (the app previously used the generic default).

## Android TV app
- **Back button:** Back on the server screen used to re-open the server screen forever; it now exits the app. Back on the live map still returns to the server screen.
- **Remote control:** after leaving the map, the hidden control bar swallowed every key press on the server screen. State is now fully reset when leaving the map, and the Menu key no longer leaves a background WebView running.
- **No third-party dependency:** SUB/WAVE radio uses Android's built-in `MediaPlayer` instead of Media3 ExoPlayer, so the project builds without downloading libraries. (ExoPlayer handles more exotic stream types, such as DASH, than `MediaPlayer`; ordinary MP3/AAC Icecast/Shoutcast streams work with both.)
- Pause/resume the WebView with the activity.

## Packaging
- Both signed APKs are now included: `dist/STARFALL-Android-12.8.1.apk` and `dist/STARFALL-AndroidTV-12.8.1.apk`, with copies at `public/starfall-android.apk` and `public/starfall-android-tv.apk`.
- New route `/get-android-tv-app` serves the TV APK (the phone APK was already served at `/get-android-app`).
- `scripts/build-apk-cli.sh` rebuilds the APKs without Gradle.
- Version bumped to 12.8.1 in the server, GM page, package files, both Gradle projects and the pinned-version tests. The Home Assistant integration is unchanged (1.8.0).

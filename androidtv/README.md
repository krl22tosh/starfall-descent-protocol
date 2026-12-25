# STARFALL for Android TV (Shield, projector, …)

This Android TV project opens the existing shared STARFALL TV scene at `/` and plays SUB/WAVE through Android's built-in `MediaPlayer`, with narration through the system text-to-speech engine via the `StarfallNative` bridge. The map, camera work, UI animations, and soundscape remain the game's TV renderer; the Activity enables hardware acceleration and a hardware WebView layer. This is GPU-accelerated WebView rendering, not a separate OpenGL rewrite of the map. Version tracks the server (12.30.0).

Music and narration start **without a remote press** inside the app: the WebView allows media without a gesture and the page auto-unlocks when the native bridge is present (the "Press OK for sound" pill is only for plain browsers).

## Get the APK from GitHub (easiest)

GitHub compiles both apps on every relevant change: repo **Actions → "Android APKs" → latest run → Artifacts → `STARFALL-AndroidTV-<version>-debug`**. Unzip into Downloads, then run `scripts/install-tv-apks.ps1` from the repo root — it ADB-installs to Karl's NVIDIA Shield (192.168.1.180:5555) and HY300 Pro projector (192.168.1.138:5555), handling signature mismatches explicitly (never wipes silently), and launches the app.

Signing note: CI debug APKs are signed with GitHub's ephemeral debug key unless the maintainer adds signing secrets (`STARFALL_KEYSTORE_BASE64`, `STARFALL_KEYSTORE_PASSWORD`, `STARFALL_KEY_ALIAS`, `STARFALL_KEY_PASSWORD` in Actions secrets). Installing over a differently-signed build needs an uninstall first; the install script asks before doing that. Never commit a keystore or password to this public repo.

## Build the APK yourself

1. Open this `androidtv` folder in Android Studio with JDK 17 and Android SDK 37 installed (or run `./gradlew assembleDebug`).
2. The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.
3. Install with `adb install -r app/build/outputs/apk/debug/app-debug.apk` or sideload it. Optionally copy it to `public/starfall-android-tv.apk` on the server so `/get-android-tv-app` serves it; without a dropped-in APK that route returns an honest 404 pointing at GitHub Actions.

## First launch

Keep the TV device and game server on the same local network. Enter the game server's address, e.g. `http://192.168.1.182:8090`. Do not enter `localhost`; on the TV that points back at the TV itself. Set the SUB/WAVE stream address in the game host's `/gm` settings; the app receives it and switches its native radio player. The remote's Play/Pause key controls the radio; Menu opens the server/radio bar; if the server can't be reached, OK retries. Back on the live map returns to the server screen; Back on the server screen exits.

The app has no third-party libraries and registers the Leanback launcher category.

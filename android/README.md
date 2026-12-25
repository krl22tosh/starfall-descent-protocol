# STARFALL Android app

This Android Studio project wraps STARFALL's `/app` page in a native Android WebView. The page provides Player and GM tabs, and loads the game from the local server so its shared map, graphics, Socket.IO actions, and audio remain live. Version tracks the server (12.28.1).

## Get the APK from GitHub (easiest)

GitHub compiles both apps on every relevant change: repo **Actions → "Android APKs" → latest run → Artifacts → `STARFALL-Android-<version>-debug`**. Unzip and install/sideload the APK.

Signing note: CI debug APKs are signed with GitHub's ephemeral debug key unless the maintainer adds signing secrets (below). If a differently-signed build is already installed, Android refuses the update — uninstall first, then install (you'll re-enter the server address).

Optional stable signing for the maintainer: add Actions secrets `STARFALL_KEYSTORE_BASE64` (base64 of the keystore file), `STARFALL_KEYSTORE_PASSWORD`, `STARFALL_KEY_ALIAS`, `STARFALL_KEY_PASSWORD`. The workflow then signs with that key and installs update in place. Never commit a keystore or password to this public repo.

## Build the APK yourself

1. Open this `android` folder in Android Studio with JDK 17 and Android SDK 37 installed (or run `./gradlew assembleDebug`).
2. The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.
3. Optional: copy it to `public/starfall-android.apk` in the game server project; the Android QR on the TV (`/api/app-qr` → `/get-android-app`) then downloads it. Without a dropped-in APK that route returns an honest 404 pointing at GitHub Actions. The browser-play QR remains `/api/join-qr` → `/play`.

On first launch, enter the game server's Wi-Fi address, for example `http://192.168.1.182:8090`. `localhost` on an Android phone means that phone itself; use the server's LAN address. The app permits local HTTP so it can connect to a home game server without HTTPS, keeps the screen on during play, and returns to the setup screen with an explanation if the server can't be reached.

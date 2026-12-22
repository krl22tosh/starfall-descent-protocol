# STARFALL Android app

This Android Studio project wraps STARFALL's `/app` page in a native Android WebView. The page provides Player and GM tabs, and loads the game from the local server so its shared map, graphics, Socket.IO actions, and audio remain live.

## Build the APK

1. Open this `android` folder in Android Studio with Android SDK 37 installed.
2. Wait for Gradle sync, then select **Build → Build APK(s)**.
3. Android Studio writes the installable debug APK under `app/build/outputs/apk/debug/app-debug.apk`.
4. Copy the APK to `public/starfall-android.apk` in the game server project. The separate Android QR on the TV (`/api/app-qr`) then downloads the APK. The original browser-play QR remains `/api/join-qr` and still opens `/play`.

On first launch, enter the game server's Wi-Fi address, for example `http://192.168.1.20:8090/app`. `localhost` on an Android phone means that phone itself; use the computer's LAN address. The Android app permits local HTTP so it can connect to a home game server without HTTPS.

## Prebuilt APK

`dist/STARFALL-Android-12.8.2.apk` is a signed build of this project. A copy is bundled at `public/starfall-android.apk`, so the Android QR code on the TV (`/api/app-qr` → `/get-android-app`) downloads it with no extra steps.

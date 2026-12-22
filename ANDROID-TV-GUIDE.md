# STARFALL Android, phone and NVIDIA Shield guide

## Recommended browser setup
Run STARFALL on a host reachable from the home network. Open /tv on the Shield and /mobile on each phone. Scan the player join QR. Confirm all players appear in the same campaign. The normal join QR points to /mobile; the app QR is a separate download route.

## Android phone application
The checked-in android project wraps the server's /app page in a native Android WebView. Its README specifies Android Studio and Android SDK 37.
1. Open the android folder in Android Studio.
2. Install/use Android SDK 37 and allow Gradle sync.
3. Select Build → Build APK(s).
4. The debug APK is written to app/build/outputs/apk/debug/app-debug.apk under the Android project.
5. Install it and enter the server URL, e.g. http://192.168.1.182:8090/app.
Do not enter localhost on the phone; that means the phone itself.

## Android TV / Shield application
The androidtv project uses a WebView to render the existing TV scene. Its README specifies JDK 17 and Android SDK 37.
1. Open androidtv in Android Studio.
2. Install/use JDK 17 and Android SDK 37.
3. Allow Gradle sync and select Build → Build APK(s).
4. The debug APK is under androidtv/app/build/outputs/apk/debug/app-debug.apk.
5. Sideload it or install with ADB: adb install -r app/build/outputs/apk/debug/app-debug.apk.
6. Enter the game server's LAN address. Do not use localhost.

## Audio
The Android TV project uses Android MediaPlayer for supported radio streams. Configure the actual SUB/WAVE stream URL in GM settings. The TV browser may require pressing OK once to enable audio.

## Compatibility
The 12.16.1 changelog says Android source and compiled APKs were unchanged from 12.14.0 while server/browser clients changed. Test join, map, controls and audio on actual devices after upgrades. The old dist APK filenames in the project README are historical references; verify release assets before distributing them.

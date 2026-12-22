# STARFALL for NVIDIA Shield / Android TV

This Android TV project opens the existing shared STARFALL TV scene at `/` and plays SUB/WAVE through Android's built-in `MediaPlayer`. The map, camera work, UI animations, and soundscape remain the game's TV renderer; the Activity enables hardware acceleration and uses a hardware WebView layer so the Shield GPU can composite and render the existing Canvas scene. This is GPU accelerated WebView rendering, not a separate OpenGL rewrite of the map.

## Build the Shield APK

1. Open this `androidtv` folder in Android Studio with JDK 17 and Android SDK 37 installed.
2. Let Gradle sync, then select **Build → Build APK(s)**.
3. The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.
4. Install it on the Shield by sideloading the APK or installing it with Android Debug Bridge.

## First launch

Keep the Shield and game server on the same local network. Enter the game computer's address, such as `http://192.168.1.20:8090`. Do not enter `localhost`; on the Shield that would point back to the Shield itself. Set the SUB/WAVE stream address, usually `http://192.168.1.20:7700/stream.mp3`, in the game host's `/gm` settings. The Shield app receives that setting and switches its native radio player. The remote's Play/Pause key controls the radio; Menu opens the server address screen.

The app has no third-party libraries: stream playback uses Android's built-in `MediaPlayer` (MP3/AAC/Ogg Icecast and Shoutcast streams), and it registers the Leanback launcher category. Back on the live map returns to the server screen; Back on the server screen exits the app.

## Prebuilt APK

`dist/STARFALL-AndroidTV-12.8.2.apk` is a signed build of this project (also served by the game at `/get-android-tv-app`). Install it with `adb install -r dist/STARFALL-AndroidTV-12.8.2.apk` or sideload it with a file manager.

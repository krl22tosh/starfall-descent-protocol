# Upgrade to STARFALL 12.9.0

1. Back up the current STARFALL project and campaign saves.
2. Extract this release over the application files.
3. Preserve your existing `.env` and `data/` directory. Do not replace campaign saves with the sample data.
4. From the project directory run `docker compose up -d --build`.
5. Check `http://YOUR-SERVER:8090/healthz` (use your configured port) and confirm version `12.9.0`.
6. Refresh `/play` or reopen `/app` on Android. The mobile and Android TV wrappers connect to the server-hosted game.

## Existing campaigns

On server startup, the save migration converts the old opening Frigate into the Captain Ship and adds a Commander Ship if one is missing. It preserves existing colonies, units, explored tiles, diplomacy and campaign progression. A new game begins with Captain Ship, Commander Ship and Settler Convoy.

## Android APKs

The Android and Android TV wrapper sources and build metadata are updated to version 12.9.0 / versionCode 12090. The prebuilt APK binaries included in this archive are still the 12.8.2 wrappers because an Android SDK was not available during this build. Those wrappers load the game from your server, so the updated server-hosted gameplay is delivered after connecting; rebuild the APKs with the provided Gradle projects when you have an Android SDK configured.

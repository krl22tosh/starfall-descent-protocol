# STARFALL 5.5.0 Upgrade

## Server deployment
1. Back up the existing `data/` directory. Keep it when replacing the application files.
2. Extract this release over the application directory (do not overwrite or delete `data/`).
3. Rebuild and start the service:

```bash
mkdir -p backups
cp -a data "backups/data-before-5.5.0-$(date +%Y%m%d-%H%M%S)"
docker compose up -d --build
docker compose logs --tail=100 starfall
```

4. Retrieve the generated Home Assistant administrator token:

```bash
docker exec starfall cat /app/data/admin-token.txt
```

If you set `STARFALL_ADMIN_TOKEN` in `.env`, use that value instead. Treat this token like an administrator password. Do not post it or expose it to player devices.

## Install the Home Assistant integration
1. Copy `custom_components/starfall` from this release into `<Home Assistant config>/custom_components/starfall`.
2. Restart Home Assistant.
3. Open **Settings → Devices & services → Add integration → STARFALL**.
4. Enter the STARFALL server URL (for example `http://192.168.1.182:8090`) and the administrator token.
5. Open the new **STARFALL** entry in the Home Assistant sidebar. The Command dashboard is registered automatically and is restricted to Home Assistant administrators.

The integration creates:
- `sensor.starfall_game` — turn, phase, player roster, player statistics, resources, active operations and campaign metrics.
- A sidebar command dashboard with the current galaxy map and GM controls.
- Services `starfall.gm_action`, `starfall.delete_player`, and `starfall.refresh`.

Supported `starfall.gm_action` values: `pause`, `resume`, `advance`, `restart_same`, `restart_new`, `quick`, `standard`, `end`, `grant`, `set_objective`, `difficulty`, `doom`, `timer`, `traitor`, `surge`, `leviathan`, `spawn`, and `scene`. The `text` field carries objective/narration text, difficulty, doom turn, timer seconds, surge variant, or hostile faction as appropriate.

Player deletion is destructive. It removes that player's fleets and beacon ownership, cancels their convoys/expeditions, removes diplomatic links, and converts their colonies to unclaimed settlements. The dashboard asks for confirmation before issuing the delete request.

## Android and Android TV
The Android source projects have versionName `5.5.0` and versionCode `550`. APK builds were attempted but were blocked because this environment cannot download Gradle 9.6.0 and has no Android SDK/platform installed. Build on a machine with Android SDK Platform 37, Build Tools, Java 21, and network access:

```bash
cd android && ./gradlew assembleDebug
cd ../androidtv && ./gradlew assembleDebug
```

Outputs will be under each project's `app/build/outputs/apk/debug/`. Do not use the older 2.7.x APKs as 5.5.0 builds.

# Upgrade STARFALL to 5.0.0

**Back up and preserve your existing `data/` directory.** It contains your galaxy, player identities, civilization treasuries, alliances, campaign progress, and AI settings.

## 1. Back up your save

From your current STARFALL project directory:

```bash
mkdir -p backups
cp -a data "backups/data-before-5.0.0-$(date +%Y%m%d-%H%M%S)"
```

## 2. Replace application files

Extract the 5.0.0 ZIP over the current project directory. Preserve `data/`; do not replace it with the archive's empty placeholder folder.

## 3. Rebuild and start

From the directory containing `docker-compose.yml`:

```bash
docker compose up -d --build
```

The host port remains `8090`.

## 4. Verify

```bash
docker compose ps
docker compose logs --tail=100 starfall
curl http://localhost:8090/healthz
```

The health endpoint should report version `5.0.0`. Open the TV display at `http://SERVER-IP:8090/` and the player controller at `http://SERVER-IP:8090/play`. The Android phone wrapper opens `/app`, which embeds the current `/play` UI.

**Never run `docker compose down -v` for this upgrade.**

## New civilization systems
- Your existing cities default to Balanced specialization. You can reorganize each city from Empire → Cities for 8 influence, once per cycle.
- Civilization eras are earned from technology, city count, total population, and territory; they are not granted automatically by save migration.
- Civilization edicts cost 18 influence and last three production cycles. One edict can be active at a time.
- New districts are available in the city production queue. District capacity increases as population grows. City specializations and new districts affect actual per-cycle yields.
- Existing alliances, war states, trade restrictions, city ownership, technology, and campaign progression are retained.

## Android builds
The Android phone and Android TV source projects have version metadata 5.0.0 / versionCode 500. The included APKs are legacy 2.7.x binaries, not newly built 5.0.0 APKs. On a machine with Android SDK and Gradle available:

```bash
cd android && ./gradlew assembleDebug
cd ../androidtv && ./gradlew assembleDebug
```

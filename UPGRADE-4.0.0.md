# Upgrading an existing STARFALL installation to 4.0.0

**Keep your existing `data/` directory.** It contains the shared campaign save and AI settings.

## 1. Back up the live save

Run this from your current STARFALL project directory:

```bash
mkdir -p backups
cp -a data "backups/data-before-4.0.0-$(date +%Y%m%d-%H%M%S)"
```

## 2. Replace the application files

Extract the 4.0.0 archive and copy the new application files into the existing project directory. Do not overwrite or delete `data/campaign.json` or `data/ai-settings.json`.

If installing into a new directory instead, copy the old `data/` directory into the new project directory before starting Compose.

## 3. Rebuild and start

From the directory containing `docker-compose.yml`:

```bash
docker compose up -d --build
```

The Compose service is named `starfall`, and the default host port is `8090`.

## 4. Verify

```bash
docker compose ps
docker compose logs --tail=100 starfall
curl http://localhost:8090/healthz
```

The health endpoint should report version `4.0.0`. Open the TV display at `http://SERVER-IP:8090/` and the phone controller at `http://SERVER-IP:8090/play`.

**Do not use `docker compose down -v`.** The campaign is stored in the bind-mounted `./data` folder, but removing volumes is unnecessary and risks unrelated persistent data.

## Android builds

The Android phone and Android TV project metadata is updated to 4.0.0. The APKs included in `dist/` are legacy 2.7.6 binaries; build new APKs with the Android Gradle wrappers on a machine configured with the required Android SDK.

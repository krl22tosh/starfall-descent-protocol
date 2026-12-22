# Upgrading STARFALL to 4.1.0

**Back up and preserve your existing `data/` directory.** It contains the shared campaign save and AI settings. The migration retains your galaxy, crew, resources, operation history, and existing captain research progress while merging completed technologies into the shared civilization.

## 1. Back up the save

Run this from your current STARFALL project directory:

```bash
mkdir -p backups
cp -a data "backups/data-before-4.1.0-$(date +%Y%m%d-%H%M%S)"
```

## 2. Replace the application files

Extract the 4.1.0 archive and copy the application files into your existing project directory. Keep the existing `data/` directory; do not replace it with the archive's empty `data/` folder.

## 3. Rebuild and start

From the directory containing `docker-compose.yml`:

```bash
docker compose up -d --build
```

The Compose service is `starfall`; the default host port is `8090`.

## 4. Verify

```bash
docker compose ps
docker compose logs --tail=100 starfall
curl http://localhost:8090/healthz
```

The health endpoint should report version `4.1.0`. Open the TV display at `http://SERVER-IP:8090/` and the phone controller at `http://SERVER-IP:8090/play`.

**Do not use `docker compose down -v`.**

## Gameplay changes
- Open the Empire tab on a phone to select research. Research is no longer automatically chosen; completed technology unlocks for the whole crew.
- Any captain can found a colony, build districts at allied settlements, and link trade routes. Builder and Settler captains receive a cost advantage.
- Cities grow over time. Build a Habitat Arcology to raise the population cap and expand borders faster. Territory outlines appear on the shared galaxy map.
- Tactical engagement prompts now have a working click handler. If the selected fleet is not eligible or hostiles are too far away, the server returns a visible reason.

## Android

Android phone and Android TV source project metadata is updated to 4.1.0. Included APKs are legacy binaries and have not been rebuilt. Build fresh APKs with the Gradle wrappers on a machine configured with the Android SDK.

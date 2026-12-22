# Upgrade STARFALL to 4.2.0

**Back up your existing `data/` directory first and preserve it during deployment.** The server migrates the existing save in place; do not start with an empty save unless you want a new galaxy.

## 1. Back up the save

From the current STARFALL project directory:

```bash
mkdir -p backups
cp -a data "backups/data-before-4.2.0-$(date +%Y%m%d-%H%M%S)"
```

## 2. Replace application files

Extract the 4.2.0 archive over the existing project directory. Preserve the existing `data/` directory and its AI settings.

## 3. Rebuild and start

From the directory containing `docker-compose.yml`:

```bash
docker compose up -d --build
```

The default host port remains `8090`.

## 4. Verify

```bash
docker compose ps
docker compose logs --tail=100 starfall
curl http://localhost:8090/healthz
```

The health endpoint should report version `4.2.0`. Open the TV display at `http://SERVER-IP:8090/` and the phone controller at `http://SERVER-IP:8090/play`. The Android app wrapper opens `/app`, which embeds the same current `/play` page.

**Do not use `docker compose down -v`.**

## Save migration and gameplay
- Existing shared credits, alloys, crystals, food, and influence are divided among the existing captains to create separate civilization treasuries.
- Each captain keeps their existing technology progress; old shared discoveries are copied forward so the save does not lose research. Future discoveries are independent.
- Existing player-owned colonies remain with their recorded owner. New rival faction cities and AI development are introduced as the game advances.
- Existing foreign trade lanes are suspended until their two civilizations are allied. Own-city routes continue to function.
- Existing campaign history, Leviathan saga state, crew identities, and galaxy data are preserved.

## How to play the new civilization game
1. Open **Empire** on your phone. Choose your government and civic policy.
2. Select your own research project; other captains do not automatically receive your future discoveries.
3. Select one of your cities and queue districts. Extract strategic deposits to supply Refineries, Trade Exchanges, and Data Centers.
4. Expand by founding new colonies and growing existing populations. The TV and phone maps show colored territorial borders.
5. Decide how to treat other captains: stay neutral, propose and accept alliances, or declare war. Trade is available only while allied. War enables attacks on rival fleets and cities, including tactical engagements.
6. Compete with the Choir, Syndicates, Helix, and other players to become the largest civilization.

## Android builds
The Android phone and Android TV source projects have version metadata 4.2.0. APK rebuild was not completed in this environment because the Gradle distribution download was unavailable. On a machine with Android SDK 37 and Gradle access, build with:

```bash
cd android && ./gradlew assembleDebug
cd ../androidtv && ./gradlew assembleDebug
```

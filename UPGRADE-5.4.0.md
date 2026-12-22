# Upgrade to STARFALL 5.4.0

STARFALL 5.4.0 adds the living-galaxy gameplay systems and player/TV Intel displays. Existing campaigns are migrated automatically; keep the `data/` directory intact.

## Back up and deploy

From the directory containing your current `docker-compose.yml`:

```bash
mkdir -p backups
cp -a data "backups/data-before-5.4.0-$(date +%Y%m%d-%H%M%S)"
```

Replace the application files with the 5.4.0 release while preserving `data/`, then rebuild:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 starfall
curl http://localhost:8090/healthz
```

The health endpoint should report version `5.4.0`.

## Browser testing order

1. Open `/play`, join a campaign and open **INTEL**. Confirm the rotating contract board appears; claim one contract and check that progress/optional objectives update after cycles.
2. Produce a Pathfinder Scout, Frontier Explorer or Ranger Team. Move it to a discovered anomaly/derelict and start a multi-stage expedition. Keep the site clear and the unit in place while the stages progress.
3. Complete a wreck expedition and confirm the Precursor Interceptor blueprint appears in the city production selector. Complete an archive expedition and confirm the Precursor Archive district becomes available.
4. Establish a second colony. Select a fleet while at one colony, launch a Supply Convoy to the other, and keep a warship within one hex to escort it. Verify delivery and rewards.
5. Respond to a refugee distress signal, move a ship to the marked convoy and use **RESCUE REFUGEES**. Verify the nearby colony gains population.
6. Watch for resource rushes, pirate blockade raiders and hostile station refits. Confirm blockaded trade routes pause their income until the route is safe.
7. Test the same live operations on the TV display. The operations card should show contracts, expeditions, convoys, refugee alerts and director pressure.

## APK status

Android and Android TV Gradle metadata is updated to 5.4.0 / versionCode 540, but APK compilation and device testing are intentionally deferred until browser testing is complete. Legacy APK files in the archive are unchanged.

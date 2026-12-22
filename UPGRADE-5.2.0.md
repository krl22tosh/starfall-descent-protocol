# Upgrade to STARFALL 5.2.0

1. Back up the existing `data/` directory before replacing application files.
2. Extract this release over the existing STARFALL application directory.
3. Preserve the existing `data/` directory and its campaign saves.
4. Rebuild/restart the server with `docker compose up -d --build`.
5. Verify with `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.
6. Open the browser game and join the current campaign. Existing saves are migrated automatically.

## New systems

- **Commanders:** select a commander vessel in the field-unit selector. Its card shows level, XP and ability points; spend a point on one of the four commander branches. The first flagship is a commander. Additional Command Cruisers require Strategic Command Networks, a Command Academy district, 850 credits, 360 alloys, 160 crystals, 35 influence and 22 production cycles. There is no fixed maximum number of Commander Ships or active commanders; each requires a Command Academy and Strategic Command Networks.
- **Exploration:** queue a Frontier Explorer, select it and use `FRONTIER SURVEY` from its current hex. Survey missions chart more space and reward research/credits for new discoveries.
- **Mining:** queue a Survey-Mining Rig. Move it onto a strategic deposit tile already inside your territory and choose `BUILD EXTRACTION FACILITY`. Mines add strategic stockpiles every cycle while they remain in controlled, supplied territory.
- **Defense:** queue a Defense Engineer, move it to an owned frontier tile and choose `BUILD DEFENSE PLATFORM`. The platform automatically fires on hostile and at-war fleets within two hexes.
- **Territory:** city growth no longer automatically expands borders. Queue a Beacon Tender (or use Engineer Corps). Move it to a viable tile adjacent to your current territorial network and choose `PLANT COMMUNICATIONS BEACON`. All hostile fleets and stations within two hexes must be cleared first. Beacons expand borders, support nearby fleet movement, link supply coverage and require upkeep.
- **Events:** dormant hostile stations, pirate raids and ancient signals can appear as the match progresses. Explore, defend and investigate to benefit from or survive them.

## Browser-first validation

The game rules and browser UI are the primary test target in 5.2.0. Android APK compilation and physical device testing are intentionally deferred until browser testing is complete. Keep the previous release ZIP and the `data/` backup until the new campaign is confirmed working.

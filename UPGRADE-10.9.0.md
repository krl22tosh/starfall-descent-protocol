# Upgrade to STARFALL 10.9.0

1. Back up the existing `data/` directory.
2. Extract this release over the existing STARFALL project directory.
3. Preserve the existing `.env` file and all contents of `data/`.
4. Rebuild and start the application:

```bash
docker compose up -d --build
```

5. Check `/healthz`; the reported version should be `10.9.0`.
6. Open `/play`, tap one of your cities, and open **CITY PLANNER**.
7. Choose a building and press **PLACE**. The client switches to the galaxy map and highlights open hexes in that city's territory. Tap one to construct the building.
8. Reopen the City Planner to upgrade buildings or advance the city through its development tiers.

Construction and city upgrades do not require a dreadnought, fleet, movement points or fleet action points. The Game Master must not have paused or be resolving the campaign, and the player must not have submitted their turn.

# Upgrade to STARFALL 5.3.0

1. Back up the existing `data/` directory.
2. Extract the release over the existing application directory.
3. Preserve `data/` and all existing campaign saves.
4. Rebuild/restart with `docker compose up -d --build`.
5. Verify `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.
6. Open `/play` in the phone browser and `/` on the TV browser.

## What changed

- The phone's MAP destination is now the **Bridge**. It contains a live command-intelligence summary and a recommended next field opportunity based on the selected unit.
- EMPIRE remains the civilization/research/production workspace; LOG is now **Intel**.
- The TV active-operations card now includes a Galactic Situation readout for beacons, industry, hostile contacts and charted galaxy coverage.
- The TV visual hierarchy and contrast have been refreshed for a larger display.

No new save migration is required. No gameplay rules or resource values were changed in this UI-focused release.

## Testing order

Browser first: verify player join, Bridge/Empire/Intel navigation, map selection, unit guidance, actions, and turn completion. Verify the TV's strategic pulse updates after a beacon, mine, defense platform or hostile contact changes. Android APK compilation and physical-device testing are intentionally deferred.

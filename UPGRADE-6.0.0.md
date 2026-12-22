# Upgrade to STARFALL 6.0.0

1. Back up the existing `data/` directory, including `campaign.json`, `ai-settings.json`, and `admin-token.txt`.
2. Replace application source with the 6.0.0 release. Do not delete or replace `data/`.
3. Rebuild/restart the container using the existing Compose project and volume mounts.
4. Verify `GET /healthz` reports version `6.0.0`.
5. Existing campaigns are migrated in memory to real-time mode. Captain IDs, tokens, galaxy, cities, research, contracts and progression are retained.
6. In Home Assistant, update the integration folder to `custom_components/starfall/` from this release and restart Home Assistant. The integration manifest is version `1.2.0`; if the entity already exists under a suffixed ID, the updated panels search for it automatically.
7. Open `/play` on a phone. The console should show `LIVE RTS`; no player needs to press END TURN. Movement/action capacity regenerates continuously, and the strategic cycle advances automatically.

The browser build is the validation target. Android and Android TV APKs have not been compiled in this release.

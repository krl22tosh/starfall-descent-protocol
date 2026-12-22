# Upgrade to STARFALL 5.7.0

1. Back up the STARFALL `data/` directory. Keep it when updating; it contains the campaign and administrator token.
2. Deploy the 5.7.0 server files and rebuild/recreate the STARFALL container. Keep the existing bind mount `./data:/app/data`.
3. Replace `/config/custom_components/starfall/` with the integration folder from the separate HA ZIP. Confirm `manifest.json` and `__init__.py` are directly inside that folder.
4. Restart Home Assistant. Open **Settings → Devices & services → Add integration** and search for **STARFALL**. It is not added through **Add device**.
5. Use `http://YOUR-STARFALL-HOST:8090` for the default Docker Compose deployment and retrieve the token with `docker exec starfall cat /app/data/admin-token.txt`.
6. If the integration was already configured, do not add a duplicate; reload it after replacing the files.

The server campaign data is not migrated or reset by this upgrade.

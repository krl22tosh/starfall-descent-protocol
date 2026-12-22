# Upgrade to STARFALL 10.5.1

1. Back up your existing `data/` directory.
2. Replace the application files with this release.
3. Preserve your existing `.env` and `data/campaign.json` / `data/ai-settings.json`. The obsolete `data/admin-token.txt` is automatically deleted at startup.
4. Rebuild with `docker compose up -d --build`.
5. Open `/gm` directly. The Game Master console no longer asks for a STARFALL token.
6. In Home Assistant, reload the STARFALL integration. New setup requires only the STARFALL server URL. Existing config entries automatically discard the obsolete STARFALL token.
7. Open `/play`, select **EMPIRE → TECH**, and select an available technology. **INTEL** should now display Academy lessons, contracts, expeditions, discoveries, and the ship's log.

**Network security:** GM controls are open to every device that can reach the STARFALL server. Keep the service on a trusted LAN/VPN.

No campaign reset is required.

# Upgrade to STARFALL 10.6.0

1. Back up `data/` and your existing `.env`.
2. Extract this release over the existing STARFALL project, replacing application files.
3. Preserve `data/` and `.env`; do not replace them with archive defaults.
4. Rebuild and start with `docker compose up -d --build`.
5. Open `/gm` and choose the desired number of major threats in the Galactic World Generator before starting a new campaign.
6. Existing campaigns are retained. Their galaxy data is initialized with a five-threat roster the first time the updated server loads it.
7. Open `/play` → INTEL → GALACTIC THREAT NETWORK. Threats emerge over campaign cycles; dormant locations are intentionally concealed.

Threat contributions are shared campaign actions and require 120 credits, 35 alloys, 12 crystals and 20 research points. A civilization can contribute once per cycle to each crisis. Keep port 8090 restricted to your trusted LAN or VPN because STARFALL GM access is intentionally unauthenticated.

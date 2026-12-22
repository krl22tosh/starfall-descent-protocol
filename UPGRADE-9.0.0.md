# Upgrade to STARFALL 9.0.0

1. Back up the existing `data/` directory, especially `data/campaign.json`, and retain the existing `.env` file.
2. Extract this release and merge the contents of `STARFALL_Descent_Protocol_v9_0_0` over the existing project directory.
3. Do not replace the existing `data/` directory or `.env` file with the archive's examples.
4. From the directory containing `docker-compose.yml`, run `docker compose up -d --build`.
5. Check `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.
6. Open `/gm`, authenticate, and use Galactic World Generator to create a new campaign.

The Game Master generator replaces the active campaign. Back up `data/campaign.json` before starting a new campaign if you want to preserve the current one. Docker performs dependency installation; no host npm commands are needed.

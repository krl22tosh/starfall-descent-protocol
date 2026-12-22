# Upgrade to STARFALL 10.11.0

1. Back up your existing `data/` directory and `.env` file as you normally would.
2. Extract the release over the existing STARFALL project directory. Do not delete or replace `data/` or `.env`.
3. Rebuild and start with Docker Compose:

   ```bash
   docker compose up -d --build
   ```

4. Confirm `/healthz` reports version `10.11.0`.
5. Open `/play` on the captain phones. The Empire sub-navigation now includes **FRONTIER**, **ACADEMY**, and **GALACTOPEDIA**.

## Save migration

The new `starfall` campaign extension is initialized additively when a campaign loads. Existing campaign fields, cities, fleets, player tokens, research and settings are retained. New explorer assignments, mines, convoys, districts, Academy records and history are stored inside the existing campaign save.

## Notes

- Autonomous explorers advance one safe frontier sector per command cycle while the campaign is running.
- Mining installations require a mapped deposit in territory you control and have finite reserves.
- Supply convoys require two colonies you control and create a visible Supply Tender while cargo is in transit.
- Districts require an available open hex within the city's territorial radius.
- Academy rewards are optional; the main campaign does not depend on Academy participation.
- The GM API remains unauthenticated by the existing project decision. Keep the service on a trusted LAN or VPN.

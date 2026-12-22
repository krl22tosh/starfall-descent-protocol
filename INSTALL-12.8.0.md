# STARFALL 12.8.0 — Upgrade Notes

## Before upgrading

1. Stop the STARFALL Compose stack without deleting volumes: `docker compose down`.
2. Back up the existing `data/` directory and `.env` file somewhere outside the project directory.
3. Keep `data/campaign.json` if you want to preserve the current campaign. This release archive does not include campaign save data or your `.env`.

Do not use `docker compose down -v` and do not delete the existing `data/` directory.

## Install the game

1. Extract the release ZIP into your existing STARFALL project directory, replacing application source files.
2. Restore or retain the existing `.env` and `data/` directory; do not replace them with empty copies.
3. Rebuild and start through Docker Compose: `docker compose up -d --build`.
4. Check `http://SERVER:8090/healthz` and confirm version `12.8.0`.
5. Open `/gm` and confirm the scenario library reports 41 named galaxy templates.

Docker manages the Node dependencies during the image build. Do not run npm install manually on the host.

## Update Home Assistant

1. Back up the existing `/config/custom_components/starfall` directory.
2. Copy the release's `custom_components/starfall` directory into `/config/custom_components/starfall`, replacing the old integration files.
3. Restart Home Assistant (or reload the integration where supported).
4. Confirm the integration manifest reports version `1.8.0` and `sensor.starfall_game` exposes `turn_based`, `scenario_count`, `scenario_catalog` and `galaxy` attributes.
5. The GM panel includes a scenario selector. The new service is `starfall.new_galaxy`; it accepts `map_id`, optional `seed`, and `randomize_contents`.

Starting a new galaxy replaces the active campaign. The server writes a pre-generation backup, but keep your own backup of `data/campaign.json` too.

## Network safety

The GM API has no application token by design. Keep STARFALL on a trusted LAN or VPN and do not publish `/gm` or `/api/admin/*` directly to the internet. Reverse proxies must forward WebSocket upgrades for `/socket.io/`.

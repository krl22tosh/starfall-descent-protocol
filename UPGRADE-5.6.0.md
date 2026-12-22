# Upgrade to STARFALL 5.6.0

1. Back up the existing STARFALL `data/` directory before replacing application files. Preserve `data/campaign.json`, `data/admin-token.txt`, and AI settings.
2. Deploy the 5.6.0 application and restart the container.
3. Update the Home Assistant integration by copying `custom_components/starfall` into `/config/custom_components/starfall`, replacing the previous version, then restart Home Assistant.
4. The sidebar now contains **STARFALL** (administrator Game Master dashboard) and **STARFALL Player** (player-facing Captain's Console). The player panel opens the configured game server's `/player` page. Players join with their own callsign and ship or resume using their saved browser session.
5. The standalone player URL is `http://YOUR-STARFALL-HOST:PORT/player`; `/play` remains available.

The player panel does not receive or use the Game Master administrator token. Player identity continues to use the game's existing per-player socket token.

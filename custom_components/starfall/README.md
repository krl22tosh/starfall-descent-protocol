# STARFALL Home Assistant Integration

Integration version 1.7.0 connects Home Assistant to STARFALL using the game server URL only. No STARFALL administrator token is requested, stored, or sent.

## Installation

1. Copy `custom_components/starfall` into your Home Assistant `config/custom_components/` directory.
2. Restart Home Assistant.
3. Open **Settings → Devices & services → Add integration** and select **STARFALL**.
4. Enter the STARFALL server URL, for example `http://192.168.1.182:8090`.
5. The integration creates the STARFALL game sensor, Game Master sidebar panel, and separate Player launcher panel.

## Access model

The STARFALL server's Game Master HTTP and Socket.IO controls are intentionally open without a STARFALL application token, as requested. The Home Assistant sidebar panel is still registered with Home Assistant's native administrator-role requirement, and the map WebSocket command still checks the logged-in Home Assistant user's administrator role. Those are Home Assistant permissions, not a STARFALL token.

**Network warning:** Anyone who can reach the STARFALL server can use its Game Master controls, including pausing, restarting, changing settings, creating a new galaxy, and deleting players. Keep the server on a trusted LAN or VPN and do not expose port 8090 directly to the public internet.

## Home Assistant light integration

The optional light-show feature still uses a Home Assistant long-lived access token to call Home Assistant's own REST API. That token is unrelated to the removed STARFALL administrator token and remains necessary if you enable the light show.


## STARFALL 1.8.0 — turn-based Living Cosmos support

The integration now exposes the current turn-based campaign state, player roster, resources, contracts, expeditions, supply convoys, refugees, galaxy metadata, and the complete pre-made scenario catalog on `sensor.starfall_game`. The sensor attributes `scenario_count` and `scenario_catalog` report the available Game Master galaxy templates.

Services:

- `starfall.gm_action`: pause/resume, advance, restart, quick/standard campaign, difficulty, Signal turn, timer, traitor, surge, Leviathan, spawn, supply grant, objective and scene controls.
- `starfall.new_galaxy`: start a new campaign from a named scenario using its canonical seed. Set `map_id` to a scenario ID such as `map_01`; optional `seed` and `randomize_contents` override the canonical contents. The server creates a pre-campaign backup before replacing the active campaign.
- `starfall.delete_player`: remove a player from the current campaign.
- `starfall.refresh`: request an immediate state refresh.

The Game Master map websocket remains admin-only. The player sidebar panel is available without administrator privileges; the GM sidebar remains administrator-only. No STARFALL bearer token is required.

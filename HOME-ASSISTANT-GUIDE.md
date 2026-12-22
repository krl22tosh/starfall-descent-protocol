# STARFALL Home Assistant integration guide

The optional STARFALL Command Bridge connects Home Assistant to the game server. The game itself does not require Home Assistant.

## Select the integration copy
The STARFALL repository contains custom_components/starfall/. The Home Assistant Config repository contains custom_integrations/starfall/. Copy one complete folder into Home Assistant as config/custom_components/starfall/. Do not merge files from both copies. Compare manifest versions before installing. The standalone STARFALL manifest currently reports 1.8.1; its README describes the 1.8.0 feature set.

## Install
1. Back up Home Assistant.
2. Copy the complete integration folder to config/custom_components/starfall/.
3. Restart Home Assistant.
4. Open Settings → Devices & services → Add integration.
5. Search STARFALL and enter the server base URL, e.g. http://192.168.1.182:8090.
6. Inspect the created sensor/device and sidebar panels.

The manifest declares local polling and dependencies on Home Assistant http, frontend and panel_custom. No extra Python requirements are declared.

## Sensor and services
The integration README describes sensor.starfall_game with campaign state, player roster, resources, contracts, expeditions, supply convoys, refugees, galaxy metadata and scenario catalogue attributes. Exact attributes depend on the installed version.

Documented services:
- starfall.gm_action: pause/resume, advance, restart, setup, difficulty, objectives, selected events, spawn, grant and scene controls.
- starfall.new_galaxy: start a named scenario using its map ID, optional seed and randomize-contents setting.
- starfall.delete_player: remove a player and fleets.
- starfall.refresh: request immediate refresh.

Inspect the installed services.yaml and Developer Tools → Actions for exact fields.

## Security
The integration does not request or send a STARFALL bearer token. Home Assistant's own permissions still protect its panels and WebSocket actions. The STARFALL server GM HTTP/Socket.IO controls have no separate application token. Keep the server on a trusted LAN/VPN and do not expose port 8090 publicly.

## Optional lights
The optional game light show uses a Home Assistant long-lived access token to call HA's REST API. This is separate from GM authentication. Select only lights the game may control and protect the token.

## Uninstall
Remove the integration through Devices & Services, remove its folder from config/custom_components/starfall if appropriate, and restart Home Assistant. Do not remove unrelated packages or integrations.

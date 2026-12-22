# STARFALL 10.5.1 — No-Token GM Access & Command Screen Repair

## Removed STARFALL application administrator token
- Removed token generation, validation, and authentication handshake from the game server.
- Opened Game Master HTTP routes and GM/Home Assistant Socket.IO handlers without a STARFALL application token.
- Removed the GM browser login gate and localStorage token storage.
- Game Master galaxy scenario loading and launch now use same-origin requests without bearer headers.
- Removed `STARFALL_ADMIN_TOKEN` from Compose and `.env.example`.
- Existing `data/admin-token.txt` is deleted on first startup after upgrade.
- Home Assistant integration setup now asks for the server URL only; its coordinator sends no STARFALL bearer token. Existing integration entries automatically discard the legacy token field.
- The optional Home Assistant light-show still uses a Home Assistant long-lived access token for Home Assistant's own REST API; that is unrelated to STARFALL authentication.

## Empire and Intel screen repair
- Fixed mobile Empire panels not receiving the `empire-active` class, which left all sections hidden.
- Empire subtabs now activate the corresponding Civilization, Research, Cities, Captain, Relics, and Diplomacy panel.
- Intel rendering and ship-log rendering now fail independently, so one bad panel cannot suppress the other.
- Expensive Empire and Intel DOM trees are rebuilt only while their respective screen is open. This avoids reconstructing the complete research tree and Academy on every map-state update, reducing main-thread contention that could make the map appear frozen.
- Opening Research immediately renders the technology tree and makes selectable research visible.

## Versioning
- Server/browser package: 10.5.1
- Android phone and Android TV versionName: 10.5.1
- Home Assistant custom integration: 1.7.0

## Security notice
The user explicitly requested removal of all STARFALL application-level GM authentication. Anyone able to reach the STARFALL server can now use GM operations, including campaign restart, galaxy replacement, settings changes, and player deletion. Restrict port 8090 to a trusted LAN/VPN and do not expose it directly to the public internet. Home Assistant's own user-role checks on its native sidebar panel/WebSocket remain separate from STARFALL tokens.

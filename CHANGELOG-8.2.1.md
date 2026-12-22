# STARFALL 8.2.1

## Home Assistant Player Bridge
- Removed the embedded player iframe from the Home Assistant custom panel.
- Replaced it with a native responsive launcher panel that spans the available HA content width.
- Added connection status and safe HTTP/HTTPS URL validation.
- Added a copy-player-address control.
- The existing `/player` application opens directly in a separate browser tab, avoiding nested viewport clipping while retaining its full map, touch controls, and Socket.IO gameplay.
- No campaign data, player identities, or server-side game logic are changed.

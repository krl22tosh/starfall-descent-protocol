# STARFALL 5.6.0

## Second player dashboard
- Added a dedicated **STARFALL Player** Home Assistant sidebar panel alongside the administrator-only **STARFALL Command** panel.
- The player panel embeds the existing authenticated-by-player Captain's Console from the game server, so players can join, manage their empire, explore the galaxy, issue orders, research, negotiate, and end turns without seeing Game Master controls.
- Added `/player` as a stable player-console entry route; `/play` remains supported.
- Exposed the configured player-console URL as `sensor.starfall_game` attribute `player_url` for the Home Assistant panel.
- Player panel is available to non-admin Home Assistant users; the Game Master panel remains administrator-only.
- Android and Android TV version metadata advanced to 5.6.0. APKs are not included; see build results.

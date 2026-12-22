# STARFALL 12.8.0 — URL & Options Guide

Use the same host and port as your STARFALL server. Examples below use `http://SERVER:8090`; replace that with your actual address. If the container maps host port 8090 to container port 8080, use `:8090` in the browser.

## Main game pages

| URL | Purpose |
|---|---|
| `/` | Static landing page / default public index. |
| `/play` | Desktop browser captain console: create/join a civilization and issue player commands. |
| `/mobile` | Phone-browser controller. Designed for touch; join QR codes open this route. |
| `/player` | Alias of `/play` for integrations/bookmarks. |
| `/app` | Android app information/entry page. |
| `/get-android-app` | Downloads `public/starfall-android.apk` when present; otherwise redirects to `/app`. |
| `/tv` | Android TV / NVIDIA Shield shared-screen theatre. Use with `/mobile` on players' phones. |
| `/browsertv` | Browser-based TV theatre for a PC, mini-PC or smart-TV browser. Includes its own FULL SCREEN / EXIT FULL SCREEN control. |
| `/gm` | Game Master console for campaign setup and live administration. |

## Browser and mobile display options

| URL | What it changes |
|---|---|
| `/play` | Standard desktop browser surface. |
| `/play?surface=app` | Applies the app-style safe-area/layout treatment to the player console. |
| `/mobile` | Dedicated phone-browser surface with mobile controls and safe-area handling. |
| `/mobile?surface=app` | App-style presentation on the mobile route. |

Full-screen is a button inside `/play`, `/mobile`, and `/browsertv`; it is not a URL parameter. Press Escape or use EXIT FULL SCREEN to leave when supported. Browser/OS fullscreen permissions vary, especially on mobile.

## QR and utility endpoints

| URL | Method | Purpose / options |
|---|---|---|
| `/api/join-qr` | GET | SVG QR code pointing to the public `/mobile` URL. Set `PUBLIC_URL` in the server environment when the automatically detected host is not reachable by phones. |
| `/api/join-url` | GET | JSON `{url}` for the join page. Uses `PUBLIC_URL` if configured. |
| `/api/app-qr` | GET | SVG QR code pointing to `/get-android-app`. |
| `/api/radio-stations?tag=ambient` | GET | Returns up to 30 radio stations matching a tag. `tag` defaults to `ambient`, is sanitized and limited to 32 characters. |
| `/api/tts?id=ID` | GET | Returns cached/generated narration audio for a narration ID. `id=test` requests a test phrase. Requires server TTS mode and a configured TTS URL; otherwise returns 409. |
| `/healthz` | GET | Health/version JSON for monitoring. |
| `/api/universe` | GET | Public Living Cosmos state. Optional `playerId` scopes player-specific visibility: `/api/universe?playerId=PLAYER_ID`. |
| `/socket.io/socket.io.js` | GET | Socket.IO browser client served by Socket.IO; used for live multiplayer synchronization. |

## Game Master / campaign API

These endpoints are intentionally unauthenticated in this build. Keep STARFALL on a trusted LAN or VPN; do not expose it directly to the public internet.

| URL | Method | Purpose / options |
|---|---|---|
| `/api/admin/galaxy/options` | GET | Returns 41 available named galaxy scenarios, force catalogue, victory conditions and galactic event catalogue. Each scenario has a unique canonical seed, description and assigned galaxy geometry. |
| `/api/admin/galaxy/new` | POST JSON | Generates a new galaxy using the options below. This replaces the active campaign state; make a backup first. |
| `/api/admin/state` | GET | Returns the current public game state plus GM map tiles, fleets, strongholds and counts. |
| `/api/admin/action` | POST JSON | Performs a GM action; see action list below. |
| `/api/admin/players/:id` | DELETE | Removes the specified player from the current campaign. |

### New galaxy POST options (`/api/admin/galaxy/new`)

Send a JSON object. Omitted or invalid values use server defaults.

| Field | Accepted values / range | Effect |
|---|---|---|
| `mapId` | `procedural` or an ID returned in `maps` | Selects a named/canonical map preset. When `shape` is omitted, the selected preset’s own geometry is used. |
| `seed` | Integer 1–2147483646 | Reproducible galaxy generation seed. |
| `size` | `tiny`, `small`, `medium`, `large`, `huge`, `custom` | Overall galaxy scale. Default `large`. |
| `shape` | `spiral`, `elliptical`, `ring`, `irregular`, `clustered`, `filament` | Spatial arrangement of systems. Defaults to the selected scenario’s assigned geometry; procedural maps default to `spiral`. |
| `systemDensity` | 10–100 | Density of star systems. Default 60. |
| `buildable` | 5–100 | Availability of useful/buildable locations. Default 55. |
| `resources` | 5–100 | Resource abundance. Default 55. |
| `enemies` | 0–12 | Rival hostile empire count. |
| `neutral` | 0–20 | Neutral powers/actors. Default 3. |
| `hazards` | 0–100 | Environmental and navigation danger. |
| `interstellar` | 0–100 | Distance/gap between major regions. |
| `ancients` | 0–100 | Ancient sites and precursor content frequency. Default 35. |
| `uniqueFrequency` | 0–100 | Frequency of unusual/unique discoveries. Default 25. |
| `threatCount` | 1–10 | Number of major galactic threats. Default 5. |
| `events` | Boolean | Enables/disables scheduled galactic events. Default true. |
| `victories` | Array of victory IDs from `options.victories` | Victory conditions enabled in this campaign. |
| `sandbox` | Boolean | Sandbox setting; suppresses victory-condition setup when true. |
| `randomizeContents` | Boolean | Randomizes contents instead of retaining canonical preset contents. |

### GM action POST options (`/api/admin/action`)

All actions use JSON `{ "action": "...", "text": "..." }` where `text` is needed.

| `action` | `text` option | Effect |
|---|---|---|
| `pause` | — | Toggles pause. |
| `resume` | — | Resumes the campaign. |
| `advance` | — | Resolves the next turn immediately. |
| `restart_same` | — | Restarts using the current galaxy seed/map setup. |
| `restart_new` | — | Starts a newly generated galaxy. |
| `quick` | — | Starts a Quick Play campaign. |
| `standard` | — | Starts a Standard campaign. |
| `end` | — | Ends the current campaign. |
| `difficulty` | `easy`, `normal`, `hard`, `brutal` (must match engine difficulty IDs) | Changes campaign difficulty. |
| `doom` | Turn number from current turn through 99 | Sets the Signal awakening turn. |
| `timer` | Seconds, 0–900 | Sets turn timer; 0 disables it. |
| `traitor` | — | Toggles traitor mode. |
| `surge` | Optional variant: `mash`, `hold`, `sync`, `relay`, `salvage` | Starts a surge/minigame event; omitted uses default variant. |
| `leviathan` | — | Spawns the Leviathan if it has not already spawned. |
| `spawn` | `choir`, `syndicate`, `helix` | Deploys a faction unit near its stronghold; defaults to `choir`. |
| `scene` | Narration text (up to 420 characters) | Sends a live GM narration line. |
| `grant` | — | Grants a supply cache to the player economy. |
| `set_objective` | Objective text (up to 300 characters) | Updates the campaign objective. |

The game is turn-based. No RTS simulation-speed control is exposed.

## Home Assistant integration

The custom integration version is 1.8.0. It exposes `sensor.starfall_game` with turn-based state, galaxy metadata and `scenario_catalog` attributes. Available services include `starfall.gm_action`, `starfall.new_galaxy`, `starfall.delete_player` and `starfall.refresh`. The `new_galaxy` service accepts `map_id`, optional `seed`, and `randomize_contents`; the server saves a pre-generation campaign backup. The Home Assistant Game Master panel also has a scenario selector.

## Deployment notes

- Docker is the supported deployment workflow; dependencies are installed by the image build.
- Preserve `data/` and `.env` during upgrades. Back up `data/campaign.json` before starting a new galaxy or deleting players.
- Set `PUBLIC_URL` to the externally reachable base URL (without a trailing slash) when QR codes should point to a particular hostname, reverse proxy or HTTPS address.
- If using a reverse proxy, forward WebSocket upgrades for `/socket.io/` or live multiplayer updates will not work correctly.

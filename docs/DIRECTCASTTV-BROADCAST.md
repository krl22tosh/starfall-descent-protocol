# STARFALL — Galactic Network live broadcast

STARFALL now includes the spectator renderer. It captures the existing Browser TV
theatre in a dedicated broadcast presentation mode and encodes the actual live
game display as HLS for DirectCastTV.

## What runs

- STARFALL server: port \`8090\` on the Docker host (container port \`8080\`).
- Spectator renderer: port \`8088\`.
- Browser presentation: \`/browsertv?broadcast=1\`.
- HLS output: \`/live/starfall/index.m3u8\`.
- Health check: \`/healthz\`.
- DirectCastTV M3U: \`/broadcast.m3u\` on the STARFALL server.
- Channel number: \`879\`.

The renderer follows the existing shared TV presentation. The TV client already
tracks the public campaign state and its automatic camera/event focus; broadcast
mode removes join prompts and other controls that do not belong on a linear TV
channel. The renderer never joins as a player and does not send game commands.

## Configure

In the STARFALL deployment directory, add this to the existing \`.env\` file.
Use the STARFALL host's LAN IP or DNS name that Jellyfin can reach:

\`\`\`env
STARFALL_BROADCAST_STREAM_URL=http://YOUR-STARFALL-HOST:8088/live/starfall/index.m3u8
\`\`\`

Do not use the Docker-only hostname \`broadcast-renderer\` here unless Jellyfin is
also attached to the same Docker network. The URL is written into the M3U
playlist and must be reachable from the Jellyfin server.

Build and start both containers:

\`\`\`bash
docker compose up -d --build
\`\`\`

The compose file adds a \`broadcast-renderer\` service. It launches Chromium on a
virtual X display, opens the STARFALL Browser TV spectator view, and uses FFmpeg
to create a rolling HLS playlist and MPEG-TS segments. HLS files are persisted
in the Docker volume \`broadcast-data\`.

## Check the services

\`\`\`bash
docker compose ps
docker compose logs --tail=100 starfall-broadcast-renderer
curl -fsS http://127.0.0.1:8088/healthz
curl -fsS http://127.0.0.1:8090/broadcast.m3u
\`\`\`

The renderer health endpoint becomes healthy after FFmpeg is running and the
HLS playlist is being updated. The M3U endpoint returns HTTP 503 until
\`STARFALL_BROADCAST_STREAM_URL\` is set to a valid HTTP(S) URL.

## Add it to DirectCastTV

In Jellyfin, open **Dashboard → Plugins → DirectCastTV → IPTV Sources** and
add a custom source:

- Name: \`STARFALL — Galactic Network\`
- M3U URL: \`http://YOUR-STARFALL-HOST:8090/broadcast.m3u\`
- XMLTV URL: leave blank.

Save the DirectCastTV configuration and refresh Live TV channels. The channel
appears as **879 — STARFALL — Galactic Network**. If 879 is already allocated
in your own lineup, change \`tvg-chno\` in \`broadcast.js\` and its matching test.

## Renderer tuning

Optional Docker Compose variables:

| Variable | Default | Purpose |
|---|---:|---|
| \`BROADCAST_WIDTH\` | \`1280\` | Capture width |
| \`BROADCAST_HEIGHT\` | \`720\` | Capture height |
| \`BROADCAST_FPS\` | \`20\` | Capture frame rate |
| \`BROADCAST_VIDEO_BITRATE\` | \`2800k\` | H.264 video bitrate |
| \`HLS_SEGMENT_SECONDS\` | \`4\` | HLS segment duration |
| \`HLS_LIST_SIZE\` | \`8\` | Number of live segments retained |

PulseAudio loopback is attempted for game audio. If the audio device cannot
initialize in the container, the renderer continues with silent video and logs
the fallback. Video is the primary output; this keeps the channel available
even on hosts without an audio subsystem.

## Security and behavior

STARFALL's GM endpoints are intentionally open in the existing trusted-LAN
deployment model. Do not expose ports \`8090\` or \`8088\` directly to the public
internet without a VPN or reverse-proxy access control. The renderer itself
only navigates to \`/browsertv?broadcast=1\`; it does not call player or GM
mutation endpoints.

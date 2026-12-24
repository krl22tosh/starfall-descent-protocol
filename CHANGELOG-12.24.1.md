# STARFALL 12.24.1 — Galactic Network Live Broadcast

## What changed

- Added a dedicated read-only broadcast presentation mode to the existing Browser TV theatre. It hides join prompts and remote-control affordances while retaining the game's cinematic map, operational HUD, autonomous exploration and live campaign events.
- Added a containerized Playwright + Chromium + FFmpeg renderer. It opens \`/browsertv?broadcast=1\`, captures the actual live game display, and publishes a rolling HLS playlist and MPEG-TS segments.
- Added a \`broadcast-renderer\` service to Docker Compose, exposed on port \`8088\`, with persistent HLS output and a health endpoint.
- Added a validated M3U playlist builder for DirectCastTV channel 879. Invalid, non-HTTP(S), or credential-bearing stream URLs are rejected.
- Fixed the earlier M3U URL-validation expression, which could prevent the STARFALL server from starting after the initial integration PR.
- Added automated tests for playlist metadata, URL validation, broadcast presentation wiring and Docker Compose service configuration.

## Setup

Set the public HLS URL in the STARFALL \`.env\` file (use the LAN address reachable by Jellyfin):

\`\`\`env
STARFALL_BROADCAST_STREAM_URL=http://YOUR-STARFALL-HOST:8088/live/starfall/index.m3u8
\`\`\`

Then rebuild and start the stack:

\`\`\`bash
docker compose up -d --build
\`\`\`

The DirectCastTV M3U URL is:

\`\`\`text
http://YOUR-STARFALL-HOST:8090/broadcast.m3u
\`\`\`

The renderer publishes \`http://YOUR-STARFALL-HOST:8088/healthz\` for health and
\`http://YOUR-STARFALL-HOST:8088/live/starfall/index.m3u8\` for HLS playback.

## Runtime notes

- Default output is 1280×720 at 20 fps and approximately 2.8 Mbps video. These values are configurable through Docker Compose environment variables.
- PulseAudio loopback is enabled when available so browser game audio can be included. The renderer falls back to silent video if audio capture cannot initialize.
- The renderer is observational only. It opens the shared TV page and does not issue player, GM, or campaign mutation commands.
- HLS segments are stored in a persistent Docker volume named \`broadcast-data\`.
- Keep the STARFALL and renderer ports on a trusted LAN or VPN. Do not publish the open GM interface or renderer publicly without an access-control layer.

## Verification status

The automated Node tests and Docker image build must pass in CI before deployment. A live HLS playback check in Jellyfin and on the NVIDIA Shield remains an environment-level acceptance test.

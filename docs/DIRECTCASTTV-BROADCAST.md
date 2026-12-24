# STARFALL broadcast interface

STARFALL exposes a read-only state feed for a separate spectator renderer and a
DirectCastTV-compatible M3U playlist. The state feed is **not a video stream**:
a renderer must capture the STARFALL spectator view and encode it as HLS or
MPEG-TS before DirectCastTV can play it.

## Read-only state API

- `GET /api/broadcast/state` returns the current public game state, release
  version, and generation timestamp.
- The payload is generated from STARFALL's existing public-state projection.
  It does not expose player tokens, private missions, GM controls, or mutation
  endpoints.
- Responses are marked no-store and permit cross-origin reads for a renderer
  hosted separately.

The endpoint is intended for a read-only spectator client. It must never issue
player actions or write to the campaign.

## DirectCastTV playlist

Set this environment variable on the STARFALL server to the URL produced by
your video renderer:

```env
STARFALL_BROADCAST_STREAM_URL=http://broadcast-renderer:8088/live/starfall/index.m3u8
```

Then restart STARFALL and verify:

- `GET /broadcast.m3u` returns a one-channel M3U playlist.
- The playlist advertises channel number 879 and the STARFALL logo.
- The stream URL points to a real HLS or MPEG-TS video output.

In DirectCastTV, add the STARFALL `/broadcast.m3u` URL as an IPTV M3U source.
Keep the renderer and STARFALL on a trusted LAN or VPN; do not expose the
read-only state API or the video output directly to the public internet without
your own access controls.

## Renderer responsibilities

The renderer is a separate process/service. It should:

1. Open the dedicated STARFALL spectator presentation in a browser.
2. Poll `/api/broadcast/state` (or subscribe through a future transport) to
   choose camera targets and build broadcast overlays.
3. Follow autonomous exploration, discoveries, colony development, fleet
   movement, and battles without sending game commands.
4. Capture the spectator presentation and encode a continuous HLS stream.
5. Recover cleanly when the game is paused, has no active campaign, or restarts.

This repository change deliberately does not claim to implement browser capture,
FFmpeg encoding, or a hosted video relay. Those are required before the channel
can show live gameplay rather than an unavailable-stream slate.

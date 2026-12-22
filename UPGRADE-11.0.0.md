# Upgrade to 11.0.0

1. Stop the existing STARFALL container.
2. Back up the complete `data/` directory and `.env` before replacing application files.
3. Extract this release over the application directory. Do not replace `data/` or `.env` with archive content.
4. Rebuild/recreate using the existing Docker Compose workflow.
5. Verify `/healthz` reports `release: 11.0.0` and open `/play`, `/mobile`, `/tv`, and `/browsertv`.

The new `livingWorlds` and `chronicle` objects are initialized automatically when an older campaign is loaded. No campaign reset is required.


## Multiplayer campaign update
This update adds `multiplayerCampaign` to the existing campaign save. The server initializes it automatically for existing saves. Shared progression and generated-frontier joining are the defaults; no manual save conversion is required. Back up `data/campaign.json` before replacing the application files. Late-joining players receive a new frontier assignment and start with their normal flagship and settler convoy. Existing civilizations and map ownership remain unchanged.

The public `state` Socket.IO payload now includes `multiplayerCampaign` with `currentAct`, unlocked acts, per-player story progress, frontier assignments and shared chronicle entries. The join acknowledgement includes `lateJoin`, `frontierRegionId` and the campaign snapshot.

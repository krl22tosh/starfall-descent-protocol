# STARFALL configuration reference

Based on the current docker-compose.yml, Dockerfile and server.js.

## Runtime
- Docker base: node:22-alpine
- Container listener: 8080
- Host published port: 8090
- Compose service/container: starfall
- PORT: 8080
- DATA_DIR: /app/data
- Persistent mount: ./data:/app/data
- PUBLIC_URL: optional client-reachable base URL used by QR generation

## Environment variables
| Variable | Default | Purpose |
|---|---|---|
| AI_BASE_URL | empty | Optional OpenAI-compatible model endpoint |
| AI_API_KEY | empty | Optional model endpoint key |
| AI_MODEL | Compose empty; server label llama3.2:3b | General model |
| PUBLIC_URL | empty | Base URL for generated QR links |
| TTS_URL | empty | Optional compatible /v1/audio/speech endpoint |
| TTS_MODEL | kokoro | TTS model label |
| TTS_VOICE | bm_george | TTS voice label |
| TTS_API_KEY | empty | Optional TTS key |
| HA_URL | empty | Home Assistant URL |
| HA_TOKEN | empty | HA long-lived token for optional light show |
| HA_LIGHTS | empty | Comma-separated light entity IDs |

TURN_SECONDS is read while creating/upgrading older saves, but Compose comments say strategic cycles now run automatically and TURN_SECONDS is no longer the normal turn timer. Do not depend on it for current timing.

## Persistent files
- data/campaign.json: campaign state.
- data/ai-settings.json: persisted AI, audio, SUB/WAVE and HA settings; protect it and backups because it may contain credentials.
- A migration may create a .v1.bak.json save backup.

## Routes
/healthz health/version JSON; /gm Game Master; /play desktop player; /mobile phone browser; /player player route; /app Android web entry; /tv shared TV; /browsertv browser TV; /api/join-qr player QR; /api/join-url player join URL; /api/app-qr Android download QR; /get-android-app Android APK if bundled; /get-android-tv-app TV APK if bundled; /api/universe public universe state; /api/telemetry game telemetry.

## Known version inconsistency
README/changelog are labelled 12.16.1, package.json is 12.16.2, and /healthz returns 12.16.2. A startup log string still references 12.16.1. This is a source inconsistency; it should be reconciled in a separate code/versioning change.

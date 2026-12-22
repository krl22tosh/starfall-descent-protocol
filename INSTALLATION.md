# STARFALL installation and operations

This guide reflects the current Docker Compose, Dockerfile, package manifest and server routes. It is a source-based guide, not a claim that a fresh install or physical-device test has been completed.

## Architecture and requirements
STARFALL is a Node.js 22 application using Express, Socket.IO and a server-authoritative game engine. The server owns the campaign and serves the browser clients. Requirements: Linux host, Docker Engine, Docker Compose plugin, writable storage, and LAN connectivity from player/TV devices. Optional services include an OpenAI-compatible AI endpoint, compatible speech endpoint, and Home Assistant.

| Setting | Current value |
|---|---|
| Host port | 8090 |
| Container port | 8080 |
| Container | starfall |
| Runtime | Node.js 22 Alpine |
| Persistent mount | ./data:/app/data |
| Campaign save | data/campaign.json |
| Settings | data/ai-settings.json |

## Fresh installation
1. Install Docker Engine and the Compose plugin using your distribution's official instructions.
2. Clone: git clone https://github.com/krl22tosh/starfall-descent-protocol.git
3. Enter the directory and create persistent storage: mkdir -p data
4. Create a .env file. Set PUBLIC_URL to the address all phones and the TV can reach, for example http://192.168.1.182:8090. Add optional AI/TTS/HA settings only when those services are configured. See CONFIGURATION-REFERENCE.md.
5. Build and start: docker compose up -d --build
6. Check: docker compose ps; curl http://localhost:8090/healthz; docker compose logs --tail=100 starfall

## Interfaces
Replace SERVER-IP with the host's LAN address:
- GM: http://SERVER-IP:8090/gm
- Desktop player: http://SERVER-IP:8090/play
- Phone browser: http://SERVER-IP:8090/mobile
- Android entry: http://SERVER-IP:8090/app
- TV renderer: http://SERVER-IP:8090/tv
- Browser TV renderer: http://SERVER-IP:8090/browsertv

/api/join-qr creates the normal player QR and points to /mobile. /api/app-qr is a separate Android app-download QR.

## Update safely
1. Back up the complete data directory and .env outside the repository.
2. Stop the stack with docker compose down (do not add -v).
3. Update source to the intended release/commit.
4. Preserve the existing data and .env; rebuild with docker compose up -d --build.
5. Check /healthz, logs, player/browser clients, and the TV surface.

Never delete data/ or use docker compose down -v for a routine update.

## Backup and restore
For a simple consistent backup:
docker compose stop
tar -czf ../starfall-backup-$(date +%F-%H%M).tar.gz data .env
docker compose start

To restore, stop STARFALL, move the current data directory aside, extract the backup, restore its matching .env, then start the stack. Retain the pre-restore copy until the campaign is verified. Protect backups because ai-settings.json may contain service credentials.

## Security
The server source explicitly states that GM HTTP and Socket.IO controls have no separate STARFALL application token. Anyone who can reach the server may be able to pause, restart, change settings, create a galaxy or delete players. Keep port 8090 on a trusted LAN or VPN. Do not expose it directly to the public internet.

A fresh Docker build, restore drill, multi-device session, Android installation, Shield test and live HA pairing must be tested on the target hardware before being considered verified.

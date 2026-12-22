# STARFALL 8.2.0 — Code review and hardening

- Fixed generated star-system names after the fifth naming cycle. Names now receive a numeric suffix after the Roman-numeral sequence and remain unique across the galaxy.
- Added administrator-token authentication to the Game Master Socket.IO channel. Campaign controls, AI/TTS settings, and Home Assistant light configuration/test events now reject unauthenticated player sockets.
- Added a Game Master sign-in screen with local browser token persistence and reconnect authentication.
- Reused constant-time administrator-token comparison for HTTP and Socket.IO authentication.
- Updated health endpoint and Android app release metadata to 8.2.0.
- Changed Docker builds to `npm ci --omit=dev` for lockfile-reproducible dependency installation inside the container. No host npm workflow is required.
- Added functional engine regression coverage for selecting the settler, moving to a valid system, founding the first capital, and verifying AP/MP state.

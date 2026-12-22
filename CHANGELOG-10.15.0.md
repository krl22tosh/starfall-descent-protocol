# STARFALL 10.15.0 — Mobile Browser & Browser TV

- Added `/mobile`, a dedicated browser-based phone controller using the existing authoritative player session, player actions, reconnection/identity flow and game state.
- Added `/browsertv`, a separate browser television command-theatre shell with its own responsive stylesheet while retaining the shared live TV renderer and narration/audio system.
- Kept `/play`, `/app` and `/tv` intact as desktop browser, native Android app entry and Android TV entry points.
- Changed the player join QR and join URL to target `/mobile`, so phones open the browser controller directly. The Android app QR continues to target `/app`.
- Added route/surface regression tests. No campaign state or `.env` files are changed by this release.

# STARFALL 12.8.1 — Upgrade Notes

Follow `UPGRADE-12.8.0.md`'s steps (see `INSTALL-12.8.0.md`): `docker compose down` (never `-v`), keep `data/` and `.env`, extract this release over the project, then `docker compose up -d --build`. Confirm `http://SERVER:8090/healthz` reports `12.8.1`.

## Android
- Uninstall any older STARFALL APK that Android Studio built before installing the bundled ones; they are signed with a different key.
- Phone: scan the Android QR on the TV (or open `http://SERVER:8090/get-android-app`).
- Shield / Android TV: sideload `http://SERVER:8090/get-android-tv-app` or `dist/STARFALL-AndroidTV-12.8.1.apk`.

No Home Assistant changes in this release.

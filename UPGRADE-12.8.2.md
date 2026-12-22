# STARFALL 12.8.2 — Upgrade Notes

Same steps as `UPGRADE-12.8.1.md`: `docker compose down` (never `-v`), keep `data/` and `.env`, extract over the project, `docker compose up -d --build`, check `/healthz` shows `12.8.2`. Uninstall the previous STARFALL APKs, then install the new ones from `dist/` or `/get-android-app` and `/get-android-tv-app`.

# Upgrade to STARFALL 10.7.0

1. Back up your existing `data/` directory.
2. Extract this release over the existing STARFALL project.
3. Preserve your existing `.env` and `data/` directory.
4. Rebuild and restart with `docker compose up -d --build`.
5. Confirm `/healthz` reports version `10.7.0`.
6. Open `/play` and hard-refresh the browser (Ctrl+F5).

Existing campaigns are retained. New civilization-specific units appear in colony production when their civilization matches the unit's species/government and the required technology has been researched. The Command Advisor appears in the Bridge command intelligence panel.

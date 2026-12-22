# Upgrade to STARFALL 10.6.1

1. Back up `data/` and `.env`.
2. Extract this release over the existing project directory.
3. Preserve the existing `data/` and `.env` files.
4. Rebuild with `docker compose up -d --build`.
5. Reload `/play` with a hard refresh so the updated CSS and JavaScript are fetched.

No campaign reset or save migration is required for this UI-only repair.

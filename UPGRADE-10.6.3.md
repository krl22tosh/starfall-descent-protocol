# Upgrade to 10.6.3

1. Back up your existing `data/` directory.
2. Extract this release over the existing project.
3. Keep your existing `.env` and `data/` files.
4. Rebuild using `docker compose up -d --build`.
5. Confirm `/healthz` reports `10.6.3`.

No campaign reset is required. Unit orders are additive save data.

# Upgrade to STARFALL 10.5.0

1. Back up your existing `data/` directory and `.env`.
2. Extract this release and merge the files into the existing project directory.
3. Do not overwrite `data/` or `.env`.
4. Rebuild and restart using `docker compose up -d --build`.
5. Open `/player` on Android/browser or `/tv` on the Shield. The 3D renderer is enabled by default when WebGL is available.
6. Use the `3D VIEW` / `2D VIEW` control to switch modes; the preference is saved on that client.
7. Confirm `/healthz` reports version `10.5.0`.

The original 2D renderer remains available as a fallback. No campaign reset or data migration is required.

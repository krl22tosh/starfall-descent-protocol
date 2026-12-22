# Upgrade to STARFALL 10.0.0

1. Back up `data/` before upgrading. This contains campaign saves and the generated administrator token.
2. Extract this release and merge its contents into the existing STARFALL project directory.
3. Keep your existing `.env` and `data/` directory. Do not replace them with the sample `.env.example` or empty data directory.
4. From the directory containing `docker-compose.yml`, run:

   ```bash
   docker compose up -d --build
   ```

5. Check `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.

The release keeps the campaign data schema compatible; no campaign reset is intended. Docker builds the Node dependencies inside the image, so no host-side npm command is required.

The map's `FX ON/OFF` control is available in the player console and is saved per browser. The Android TV bridge retains its existing cinematic effects.

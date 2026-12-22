# Upgrade to STARFALL 8.1.1

This is a Docker Compose deployment. Do not run npm commands on the host. The Docker image installs Node dependencies during its build.

1. Back up the existing `data/` directory and retain your `.env` file.
2. Replace/merge the application source with this release. Preserve `data/` and `.env`.
3. From the project directory containing `docker-compose.yml`, run `docker compose up -d --build`.
4. Verify with `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.

The release is compatible with existing campaign data; no campaign reset is required. The `data/` bind mount must remain at `./data:/app/data`.

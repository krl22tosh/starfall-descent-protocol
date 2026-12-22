# Upgrade to STARFALL 12.7.0

1. Stop the existing STARFALL container.
2. Back up the entire existing `data/` directory, especially `campaign.json` and `ai-settings.json`.
3. Replace the application files with this release while keeping the existing Docker volume/bind mount for `data/`.
4. Start the container using the existing Compose deployment. The Docker image manages npm dependencies; do not run npm manually on the host.
5. Confirm `/healthz` reports version `12.7.0` and `/api/universe` returns a simulation state.

The release migrates campaign state additively. Do not delete the data directory. If rollback is required, stop the container and restore the pre-upgrade application files and matching data backup together.

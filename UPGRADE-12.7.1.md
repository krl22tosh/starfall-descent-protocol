# Upgrade to STARFALL 12.7.1

1. Back up the existing STARFALL campaign data directory and current deployment.
2. Stop the existing container using your normal Docker Compose workflow.
3. Extract this release and replace the application files while preserving your existing `data/` directory and `.env` file.
4. Rebuild/recreate the container using your existing Compose configuration. The Docker image manages Node dependencies; do not run npm manually on the host.
5. Open `/play` or `/mobile` and choose **INTEL** to access the Living Cosmos console. The TV display at `/tv` or `/browsertv` now includes compact cosmic telemetry.

This is a visual and interaction upgrade over 12.7.0. It does not reset campaigns or alter the existing settlement, fleet, territory or turn-resolution systems.

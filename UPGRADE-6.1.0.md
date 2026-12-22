# Upgrade to STARFALL 6.1.0

1. Back up the existing STARFALL `/app/data` directory.
2. Replace the application files with this release and rebuild/recreate the container using your existing Compose configuration.
3. Reattach the existing data volume unchanged. Do not delete or replace `data/campaign.json` or `data/admin-token.txt`.
4. Confirm the server reports version 6.1.0 and that the live simulation is running.
5. Update the Home Assistant custom component from the included `custom_components/starfall` directory, then reload the integration.
6. Hard-refresh the Home Assistant browser tab so the Player Bridge panel reloads its updated sizing stylesheet.

The upgrade does not require starting a new campaign. Existing saves with zero/legacy RTS clock timestamps are initialized automatically.

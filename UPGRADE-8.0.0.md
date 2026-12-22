# Upgrade to STARFALL 8.0.0

1. Stop the existing STARFALL container.
2. Back up `/app/data` separately. Keep `campaign.json` and `admin-token.txt` out of the source ZIP.
3. Replace the application source with this release.
4. Preserve the existing `/app/data` bind mount and admin token.
5. Run `npm ci` and restart the service.
6. Verify `/healthz`, `/player`, and `/tv`.

The save migration updates rules metadata, initializes new discovery/diplomacy fields and converts legacy mobile mining rigs into Frontier Engineers. Existing campaign data is not reset.

# Upgrade to STARFALL 7.0.0

1. Back up the STARFALL data volume.
2. Replace the application files with this release.
3. Keep the existing `/app/data` volume mounted; do not delete `campaign.json` or `admin-token.txt`.
4. Restart the container and hard-refresh the player browser.

Existing campaigns migrate to turn-based play. The current cycle remains, but any player who had been marked ready is returned to planning so nobody is accidentally locked out. The galaxy no longer advances until every active player submits END TURN. The GM can use Advance Turn if a co-op participant is unavailable.

A new campaign is recommended for the intended opening experience, but is not required for migration.

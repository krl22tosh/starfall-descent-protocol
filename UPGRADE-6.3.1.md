# Upgrade to 6.3.1

Replace the application files with this release and restart the STARFALL container. Keep the existing `/app/data` volume unchanged; do not delete `campaign.json` or `admin-token.txt`. The server repairs incomplete expeditionary starts when it loads the saved campaign.

After restart, refresh the player bridge. If an old campaign was already marked as defeated, create a new campaign after installing this fix; the hotfix prevents the premature defeat in new and repaired campaigns.

# Upgrade to STARFALL 6.2.0

1. Back up your existing `/app/data` directory.
2. Replace the STARFALL application files with this release and rebuild/recreate the container using your existing Compose configuration.
3. Reattach the existing data volume unchanged. Do not delete or replace `data/campaign.json` or `data/admin-token.txt`.
4. Update the Home Assistant integration from `custom_components/starfall` (version 1.4.0), then reload the integration or restart Home Assistant.
5. Hard-refresh the Home Assistant browser tab so the Player Bridge iframe sizing and panel styles reload.

## Campaign behavior
- Your current campaign is preserved. It will not be converted into a no-city expedition, and its existing resource map will not be regenerated.
- The new flagship + settler start, recommended resource-rich settlement site, and sparser finite deposits apply when you start a new campaign / new galaxy.
- The autonomous mining logistics behavior is available to miners in existing campaigns as well, provided they have a friendly city and accessible resource nodes.

Do not remove the existing `/app/data` volume during the upgrade.

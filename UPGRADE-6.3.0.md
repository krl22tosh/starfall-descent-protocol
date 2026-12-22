# Upgrade to STARFALL 6.3.0

1. Back up the existing `/app/data` directory.
2. Update the STARFALL application files and rebuild/restart the existing container using the current Compose configuration.
3. Preserve the existing data volume, `campaign.json`, and `admin-token.txt`.
4. Replace `custom_components/starfall` with the integration from `STARFALL_HA_Integration_6_3_0.zip`.
5. Restart Home Assistant and hard-refresh the STARFALL Player sidebar panel.

The Bridge now places the galaxy map in the center, with command/status controls on the left and selection/orders on the right. On narrow screens, use the COMMAND and ORDERS buttons at the top of the map to open side drawers.

No campaign reset is required. Existing game-server URL, token and campaign data are retained.

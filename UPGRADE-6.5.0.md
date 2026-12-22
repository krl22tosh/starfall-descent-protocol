# Upgrade to STARFALL 6.5.0

1. Back up the existing `/app/data` directory.
2. Replace the application files/container with this release.
3. Keep the existing `/app/data` volume mounted. Do not remove `campaign.json` or `admin-token.txt`.
4. Restart STARFALL and hard-refresh the browser on player devices.

No campaign reset is required. No Home Assistant integration update is required.

The map action menu now opens as a labeled command tray. Tap a map location, then tap the action you want. Use the close button to dismiss the tray. On touchscreens, drag to pan, pinch to zoom, and use the labeled map controls for precise zoom/recentering.

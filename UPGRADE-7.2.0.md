# Upgrade to STARFALL 7.2.0

Replace the application files/container image with this release while preserving the existing `/app/data` volume. Do not delete `campaign.json` or `admin-token.txt`. No campaign reset is required.

After updating, open EMPIRE → CITIES & MILITARY to see the Fleet Tracker. Every owned unit is listed with its current grid coordinates; choose LOCATE & SELECT to jump to it on the map.

This release separates captain flagship hulls from production ship hulls, gives ground units more distinct silhouettes, and automatically centers the map when switching active units. Turn-based play and the Home Assistant API are unchanged.

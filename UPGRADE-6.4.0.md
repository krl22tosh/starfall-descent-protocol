# Upgrade to STARFALL 6.4.0

1. Back up your existing `/app/data` directory.
2. Replace the application files/container with this release.
3. Keep the existing `/app/data` volume mounted. Do not delete `campaign.json` or `admin-token.txt`.
4. Restart the STARFALL container.
5. Hard-refresh the player and GM browser pages.

Existing saves are migrated in place. New campaigns use the expanded 120×72 galaxy and protected 12-cycle opening. Unspawned campaigns receive the longer cycle-45 (standard) / cycle-30 (quick) Leviathan countdown; an already spawned Leviathan is not reset. Existing campaigns keep their saved coordinates and gain newly generated outer sectors; the migration does not relocate existing colonies, fleets, or explored locations.

The Android and Android TV project version metadata is updated to 6.4.0. APKs are not included in this source release.

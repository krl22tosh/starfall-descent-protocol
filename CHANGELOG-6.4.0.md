# STARFALL 6.4.0 — Deep Frontier & Touch Command Update

## Galaxy and pacing
- World size increased to 120×72 hexes (8,640 total), four times the prior map area.
- World generation now targets approximately 740 star systems and 168 anomalies, with scaled environmental features and strategic resource deposits.
- Rival powers occupy distant frontier regions. New player expeditions deploy in the neutral interior, at least 20 hexes from hostile strongholds where possible. Cooperative player starts are separated by at least 14 hexes where suitable sites exist.
- Enemy AI uses faction-local sensor detection before choosing player fleets or colonies as targets. Distant players are not globally visible to rivals.
- Hostile forces cannot damage player fleets or colonies during the first 12 cycles. Ion storms also spare player fleets during this opening protection window. The Leviathan countdown is extended to cycle 45 in standard mode (30 in quick mode) to support a meaningful civilization-building phase. Players receive a clear alert when a rival first detects their forces.

## Touch and controls
- Added pointer-anchored mouse-wheel zoom for desktop and trackpad users.
- Retained one-finger pan and two-finger pinch zoom.
- Added a persistent concise gesture guide and accessible names for map controls.
- Increased phone map control hit targets to 44×44px.
- Flight school now explains how to use the opening to establish a capital, economy, research, defenses and an army.

## Compatibility
- Existing save data is retained. The save migration fills newly added map sectors without replacing explored tiles or the existing campaign.
- Existing campaigns retain their original map coordinates; the new frontier becomes available beyond the prior map boundary. New campaigns use the full 120×72 galaxy.
- Admin token and `/app/data` persistence are unchanged.

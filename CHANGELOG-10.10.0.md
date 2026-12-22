# STARFALL 10.10.0 — Unit Command & Expeditionary Forces

## Unit command dock
- Persistent, always-visible Bridge command dock for selecting owned units and issuing Alert, Patrol, Auto Explore, Fortify and Stop orders.
- Patrol mode now prompts for a map destination and draws its route on both the captain map and TV display.
- Auto Explore now searches beyond the currently revealed sensor radius, chooses a navigable unexplored destination and advances automatically during cycle resolution.
- Fortify is a persistent standing order that digs a unit in and applies defensive mitigation during hostile attacks.

## Expanded units
- Added general-purpose Field Medic Company, Combat Drone Platoon, Powered Heavy Infantry, Mobile Artillery Battery, Skyguard Anti-Air Team, Recon Mech Squadron and Siege Mech Battalion.
- Existing civilization-specific units remain alongside the expanded common roster.
- Field Medics passively repair nearby friendly ground units once per cycle.

## Transport ships
- Fleet Carriers carry up to six ground units.
- Assault Transport Cruisers carry up to four ground units.
- Ground units embark from an adjacent hex; transports carry embarked units when moving; cargo can deploy to an adjacent open hex.
- Cargo remains campaign-persistent and is represented in the transport manifest.

## Map and buildings
- Increased captain-map hex size and zoom ceiling.
- TV map has a modestly closer default camera framing.
- City building tiles now use distinct silhouettes and color families.
- Defense grids, batteries, heavy turrets, flak batteries and anti-capital cannons show animated rotating barrels and fire-line effects when hostiles enter their coverage.

## Compatibility
- Existing campaigns remain compatible; newly introduced cargo fields and orders default safely when absent.
- Preserve the existing `.env` and `data/` directory when upgrading.

# STARFALL 10.9.0 — City Planner & Urban Development

## City-first construction
- Added a dedicated City Planner reachable by tapping an owned city or opening Empire → Cities.
- Building construction no longer requires a dreadnought, fleet presence, fleet action points or unit movement points.
- Players choose a city, choose a district or wonder, then click a highlighted open hex within that city's territorial radius.
- Server validates ownership, city radius, occupied infrastructure, available district capacity, unique blueprints, wonder prerequisites and resources.
- Placed districts and wonders persist on their exact hexes, appear in the player and TV map, and remain associated with the city that commissioned them.
- Frontier installations such as extractors, sensor outposts, power stations, agriculture domes and communications relays remain in the separate Frontier Construction workflow.

## Building upgrades
- Buildings can be upgraded from level 1 through level 5 without a fleet.
- Upgrade costs scale with the current building level.
- Production upgrades improve research, alloys, food, credits, diplomatic output, refinery output and other building functions.
- Shipyards and barracks improve repair throughput; defensive buildings gain additional durability, range or damage mitigation/firepower as appropriate.
- Housing and biosphere upgrades increase population capacity; sensor-array upgrades extend city sensor coverage.
- Legacy buildings from existing saves are retained and can be upgraded even if they predate the placed-district system.

## City development tiers
- Added six city tiers: Outpost, Settlement, City, Metropolis, Megalopolis and Ecumenopolis.
- City upgrades require population and resources, and are managed from the City Planner.
- Higher tiers increase population capacity, economic output, durability, district capacity and (at defined tiers) territorial radius.
- City skylines become larger on the TV map as cities advance.

## Save compatibility
- Existing cities, buildings, queues, wonders, player identities and campaign state are preserved.
- Older city records migrate with tier 1 and level-1 defaults for existing buildings.
- No live campaign data or `.env` file is included in the release archive.

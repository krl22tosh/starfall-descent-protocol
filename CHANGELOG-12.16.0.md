# STARFALL 12.16.0 — Clear Galaxy, Clear Orders

## Shared galaxy / Browser TV
- Reworked the shared map's overview scale: unit, system, stronghold, building-level and construction text is suppressed while zoomed out.
- The overview labels each player's territory at their capital with the owner's name; detailed names return when zoomed in.
- Human civilizations now use a distinct, high-contrast color palette. Territory fills, borders, colony markers and fleet colors use the same player palette.
- Resource nodes retain clear symbols, with short resource-type labels only at close zoom. Mine installations have their own map marker.

## Settlers and planets
- Every unoccupied star-system planet can be settled; Terraforming is no longer a requirement or a technology/unit unlock.
- Selected Settler Convoys highlight eligible explored system hexes in green. This works for any selected settler, not only the first convoy.
- Planet types retain distinct native production profiles and now publish a short, visible planetary-perk description.

## Research and mining
- Passive city, territory, science-specialty and real-time background research has been removed. Research comes from research-producing buildings and discovery rewards.
- Strategic deposits no longer mine themselves. A matching resource extractor/mine must be built on the deposit while the hex belongs to the player's territory and is supplied by the colony network.
- Each mine identifies its resource-specific type in the inspector and on the map. Losing territorial control disables extraction.

## Unit orders
- **Alert:** hold position; notify the player only when a new hostile contact enters detection range.
- **Fortify:** spend two turn resolutions establishing a fortified field camp. Fortified units gain stronger incoming-damage reduction and a visible defensive ring.
- **Auto Explore:** continue frontier exploration, but pause for special discoveries or nearby hostile contacts and request a player decision.
- **Path To:** travel automatically to the selected distant hex. Interrupt the route if a special tile or enemy enters detection range; otherwise continue until arrival.
- Path movement checks intermediate hexes so it cannot silently pass through a special discovery or hostile detection zone.

## Compatibility
- Browser/server code and Browser TV are updated additively.
- Android and Android TV source trees, Gradle files, resources and packaged APKs remain unchanged. Existing saved terraformers can still be rendered as legacy units, but new campaigns cannot research or produce them.

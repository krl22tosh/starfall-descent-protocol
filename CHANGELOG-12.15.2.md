# STARFALL 12.15.2 — One Unit / One Hex, One Building / One Hex

- Enforced one on-map unit per hex across all players and factions. Movement pathfinding treats every other living, non-embarked unit as an occupied hex.
- Embarked cargo is exempt because it is carried inside its transport and is not a separate map unit.
- New ships and ground units deploy to the nearest available adjacent hex around their city instead of stacking on the city or an existing unit.
- City building placement rejects hexes already occupied by a building, installation, colony, or queued construction reservation.
- Construction completion and frontier district placement now consistently treat infrastructure as occupying its hex.
- Browser/Browser TV release only. Android and Android TV source, Gradle projects, resources, and APKs remain unchanged.

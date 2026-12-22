# Upgrade to STARFALL 5.1.0

1. Back up your existing `data/` directory.
2. Extract this archive over your current STARFALL directory.
3. Preserve the existing `data/` directory.
4. Run `docker compose up -d --build`.
5. Check `docker compose ps`, `docker compose logs --tail=100 starfall`, and `curl http://localhost:8090/healthz`.

Existing saves are migrated automatically. The playable map expands to 60×36 hexes; old explored space and colonies are retained. A Settler Convoy is added to any player civilization that does not already have one.

Unit production is managed in Empire → Cities. Queue an item prefixed by its category; technology-gated options unlock when the civilization researches the prerequisite. Select produced units from the unit roster, then tap a hex to move. Select a Settler Convoy and use FOUND COLONY on an unoccupied star system.

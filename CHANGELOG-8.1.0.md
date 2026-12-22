# STARFALL 8.1.0 — Command Systems Restored

- Fixed the public fleet-state serializer stripping AP and MP from every fleet. Owned units now receive their actual action and movement points, restoring unit commands, colony founding, scans, attacks, repairs, construction, and other AP-gated actions. Enemy action/movement points remain hidden.
- Empire and Intel now render when their navigation destinations are opened, with isolated error handling so a panel-render failure cannot interrupt map controls.
- Intel now refreshes its live contracts, academy lessons, expeditions, convoys, refugee alerts, mysteries, and commander record.
- Hardened Intel rendering against incomplete legacy expedition and discovery records and malformed local academy progress.
- Preserved the 8.0 gameplay systems: large frontier galaxy, anomaly perk tiles, exploration mysteries, teaching simulations, diplomacy, defenses, sensors, cloaking, Leviathan pressure, and traitor scenarios.

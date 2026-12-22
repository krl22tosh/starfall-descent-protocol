# STARFALL 10.6.2 — Expanded Galaxy Navigation

- Increased default hex size and expanded the zoom ceiling so selected hexes can carry more readable information.
- Added a persistent in-game Hex & Icon Guide covering terrain, map overlays, hazards, special tiles, and common unit actions.
- Added long-range course plotting for known destinations. The planner computes a navigable route across the galaxy and offers the furthest affordable first leg for the current movement points.
- Preserved server-authoritative movement: the planner still submits ordinary validated `move` actions; it does not teleport units or bypass terrain costs.
- Added regression tests for long-range route planning, the map guide, and larger map scale.

## Scope note
Persistent unit stances such as Alert, Patrol, and Auto Explore are not part of this release. They need server-side, per-unit orders and turn-resolution behavior so they remain active across browser refreshes and are consistent for every player. The map UI does not pretend those orders are active until that engine work is implemented.

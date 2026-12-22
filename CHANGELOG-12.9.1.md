# STARFALL 12.9.1 — Unique Captain, Recoverable Command Fleet

- Enforces exactly one personal Captain Ship per civilization. Legacy duplicate Captain Ship hulls are preserved and converted into Commander Ships rather than deleted.
- Captain Ship identity and hull persist when destroyed; no disposable emergency flagship is spawned. The original Captain Ship and its commander can be revived at the capital after three cycles.
- Every Commander Ship / Commander Cruiser and its commander can also be revived independently through the recovery chamber.
- Removes the artificial three-commander ceiling. Additional Commander Cruisers still require Strategic Command Networks, a Command Academy, and normal production resources/time.
- Captain Ship revival has a higher strategic recovery cost than Commander Ship revival. Both return at the capital with 65% hull.
- Updates the Galactic Intel recovery panel with distinct Captain / Commander labels and the one-Captain / multiple-Commanders rules.
- Fixes legacy migration so an already-destroyed Captain Ship is recognized and not duplicated during save upgrades.

## Verification

- 14 targeted 12.9 flagship, exploration, camera, combat, migration and recovery tests pass.
- Additional Commander Cruiser production beyond three active commanders is covered by regression tests.

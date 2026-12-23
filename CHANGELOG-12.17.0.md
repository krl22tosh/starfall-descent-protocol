# STARFALL 12.17.0 — Combat, Contact Clarity & Display

## Gameplay fixes
- Attack commands now carry the selected fleet ID, and the engine validates and resolves the attack with that exact owned, operational unit. This prevents stale active-fleet selection from routing a captain's attack through another ship.
- Captain ships remain combat-capable; Settler Convoys remain explicitly non-combatant.
- When a research project completes, the engine starts the next queued project or selects the next available technology automatically. Research no longer silently leaves the science directorate idle after a completion.

## Map and display fixes
- Unidentified contacts have unknown hull values (`null`); the phone and TV renderers no longer mistake unknown hull for zero hull and draw a red destroyed marker.
- Unknown contacts remain visible as faction-colored ship silhouettes, with an unknown-status bar until sensors identify their hull.
- Destroyed units use a neutral wreck marker rather than the red X contact glyph.
- TV contact silhouettes are larger and the map renderer has a more generous adaptive pixel budget.
- Android TV side cards scroll within their available space, reserve less vertical space below the side panel, and use larger readable typography.
- The TV screen includes a HULL / SHIELDS / UNIDENTIFIED legend.

## Compatibility
- Turn-based multiplayer rules, save format, server routes, and Home Assistant integration contract remain unchanged.
- No Android or Android TV APK recompilation is required.
- No Docker volumes, saves, or player data are touched.

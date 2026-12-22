# STARFALL 12.8.5 — Communal Display & Movement Repair

- Added ten communal-display views: Galaxy, Empire, Cities, Construction, Research, Fleets, Exploration, Diplomacy, Living Cosmos, and Chronicle.
- Left/right and up/down remote arrow keys cycle the views. The communal browser-TV surface no longer scrolls; player interaction remains on phones/controllers.
- Added city construction progress bars above settlements and clear turn-based production progress in the Construction view.
- Added per-player technology progress, remaining research, and current technology in the Research view.
- Building placement now queues a construction project for turn-based completion; on completion the selected hex receives a visible building-specific tile treatment and structure model rather than a floating icon.
- Fixed autonomous movement path execution: the old helper stopped before entering the requested destination hex, which caused adjacent moves and some Auto Explore turns to appear to do nothing. Auto Explore now selects a reachable frontier and executes a real path; it pauses with a log message only when no traversable route remains.
- Existing saves remain supported. No campaign data or `.env` is included in the release archive.

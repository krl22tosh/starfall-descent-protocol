# STARFALL 6.0.0 — Real-Time Strategy Conversion

- Replaced player turn readiness with continuous real-time command flow.
- Added continuous regeneration for movement points, action points, shields and captain energy.
- Rival faction tactical AI now pulses every 10 seconds; strategic economy, production, research and campaign cycles advance automatically every 60 seconds. Game Masters can pause/resume and set simulation speed from 0.5× to 3×.
- Removed remote LLM director waits from the strategic simulation path so player orders are not blocked by a slow model endpoint. AI narration remains an optional asynchronous feature.
- Removed the synchronized round-based tactical battle entry from the player UI; all visible combat now takes place on the live galaxy map with continuously regenerating command capacity.
- Updated player UI and tutorial to explain live RTS command flow.
- Ensured each captain’s flagship is the selected unit on spawn and after loading existing campaign saves.
- Improved Home Assistant entity lookup fallback and decoupled websocket registration from custom-panel registration. Integration version 1.2.0.
- Android and Android TV source metadata updated to version 6.0.0 / versionCode 600. APKs remain unbuilt; browser testing remains first priority.
- Existing campaign data and admin token must be preserved during upgrades.

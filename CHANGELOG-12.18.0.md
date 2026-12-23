# STARFALL 12.18.0 — Shared Theatre & Leviathan Campaigns

## Shared display
- Android TV and browser shared command theatre information cards are fixed in place with scrolling removed; responsive compact typography and fixed text regions are used.

## Leviathan encounters
- The timed Rift Lance quick-time sequence is replaced for Leviathan encounters by one strategic order per captain: Engage, Contain, Study, Lure, or Evacuate.
- Orders remain open until every participating player commits. There is no arbitrary 15–18 second countdown or repeated button pressing.
- Resolution applies fleet damage, coalition containment progress, and colony evacuation protection based on the team's choices.
- The threat catalogue now includes 20 distinct Leviathan species with unique descriptions and countermeasure approaches. Scenario threat selection supports up to 20 simultaneous threats.

## Compatibility
- Existing turn-based game, campaign saves, browser/phone clients, Android/Android TV protocols, and Home Assistant contracts remain additive and backward-compatible.
- No APK rebuild or campaign data migration is required.

## Verification
- Added regression coverage for shared-view scrolling, species roster size, and strategic encounter resolution. The repository test suite and live Android TV rendering must still be run before merge.

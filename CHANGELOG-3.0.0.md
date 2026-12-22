# STARFALL 3.0.0

## Included in this upgrade

- Added a WebGL procedural nebula/star backdrop with Canvas 2D fallback; the existing Canvas hex galaxy remains the strategic map renderer.
- Added shared, server-owned campaign operations for exploration, expansion, combat and research, with progress, rewards, completion history and next-operation scheduling.
- Added safe campaign-state initialization for existing v2 saves without replacing existing galaxy/player/economy data.
- Added optional 11×11 tactical encounters with authenticated Socket.IO requests, simultaneous captain command locking, movement, attacks, shield bracing, retreat, hostile response and synchronized TV/phone presentation.
- Added a TV campaign operation panel and tactical board overlay.
- Added phone campaign progress and contextual tactical battle controls.
- Updated server/package/Android project metadata to 3.0.0.

## Compatibility notes

- Existing six-player multiplayer, captain identities/tokens, nine classes, faction AI, Surge system, automatic strategic combat, TV WebView and phone WebView remain in the project.
- Existing campaign data is migrated additively. The original save is not reset by this code.
- The Android Gradle source metadata is 3.0.0, but prebuilt APKs in `dist/` and `public/` are still the original 2.7.6 binaries. Rebuild them with Android SDK 37 configured.

## Verification

- `node --check` passed for changed JavaScript files.
- `npm test`: 7 tests passed, 0 failed.
- Full server startup/browser integration and Android APK builds were not run in this environment: npm dependency installation timed out and Android SDK environment variables/SDK were unavailable.

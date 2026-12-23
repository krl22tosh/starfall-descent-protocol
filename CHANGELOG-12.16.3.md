# STARFALL 12.16.3 — Living Frontier

## Gameplay improvements

- Autonomous explorers retain the priority selected by the captain. The previous behavior silently changed the `discover` priority to `balanced` after twelve discoveries.
- Equal-scoring frontier destinations now use coordinate tie-breakers, making route selection deterministic across runs and reducing route jitter.

## Compatibility and scope

- Additive gameplay behavior only; existing campaign maps and saves are not regenerated.
- Existing browser, mobile-browser, Android, and Android TV protocols remain unchanged.
- GM routes, GM access, authentication/token behavior, and CORS are unchanged.

## Verification status

Regression tests were added for priority persistence, deterministic tie-breaking, and release metadata. They have not yet been executed in this GitHub editing session. Full gameplay, bot, browser, and device verification remains pending.

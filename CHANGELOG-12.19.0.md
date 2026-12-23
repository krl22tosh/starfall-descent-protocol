# STARFALL 12.19.0 — Campaign Economy and Frontier Expansion

## Current release

- Restores the expansion economy tick so extraction installations, city districts, and supply convoys advance every campaign cycle, whether or not an autonomous explorer is assigned.
- Preserves the expanded galactic threat roster while verifying that every threat identifier is unique.
- Keeps the browser game as the runnable target; native Android and Android TV builds remain frozen compatibility artifacts.
- Uses the package version as the server health/version source of truth.

## Validation

Run `npm test` and `npm run playtest` from the repository root.

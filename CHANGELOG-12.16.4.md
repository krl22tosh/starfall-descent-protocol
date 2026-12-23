# STARFALL 12.16.4 — Living Frontier, AI Expansion & Economy

## Frontier discoveries
- Each captain's personally charted star systems, deposits and resolved anomalies are recorded persistently.
- Survey rewards are paid once per captain and coordinate; repeated scans and save reloads do not duplicate rewards.
- Discovery records are exposed through the existing Living Frontier public state.

## Independent AI civilizations
- Additional independent empires now establish persistent outposts on unoccupied star-system tiles.
- Outposts claim map territory, consume credits/alloys, increase the empire's colony count, and appear in the galactic chronicle.
- Expansion selection is deterministic and does not overwrite player colonies, faction strongholds, or existing holdings.

## Economic feedback
- Continuous economy reports now expose per-colony output, resource consumption, net rates, logistics counts and actionable stockpile alerts.
- Food consumption scales with population, making food surpluses and shortages visible in the same economic report.
- Market pressure remains bounded; existing market and ledger response shapes are retained and extended.

## Compatibility
- Existing campaign maps and saves migrate additively; no map regeneration or reset.
- Existing client protocols and Android / Android TV builds remain unchanged.
- GM access, routes, authentication/token behavior and CORS are unchanged.

## Verification
Regression tests were added for all three systems. The test suite, bot playtest, fuzzing, Docker build, browser testing and physical Android/Android TV verification have not yet been run for this branch.

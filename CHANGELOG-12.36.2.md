# STARFALL 12.36.2 — legendary salvage cache double-count fix

Main validation went red after the PR #47 merge: a legendary salvage cache was counted twice in telemetry (5 caches opened, rarity total 6). `open()` in `directives.js` already increments `d.totals[rarity]` generically for every rarity; the legendary branch incremented `d.totals.legendary` a second time — the same bug fixed for unique caches in 12.36.0. Removed the duplicate increment. Audited all rarity branches (common/rare/epic/legendary/unique): legendary was the only remaining double-count. Gameplay/loot unchanged; only the counter.

Version 12.36.2 / versionCode 12362, server + both apps. Karl merges.

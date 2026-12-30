---
name: hermes-starfall-scout
description: Daily STARFALL health/balance scout via the starfall MCP server (read-only).
---

# STARFALL Scout (Hermes)

Use the `starfall` MCP server tools. Read-only: never call
`spawn_test_scenario`, `apply_balance_tweak`, or `restart_server`, and never
touch Karl's live session.

## Daily check

1. `get_server_status` — report version; flag if unreachable or version changed.
2. `get_game_state` — turn, phase, players, fleet/colony/hostile counts.
3. `recent_events` (limit 25) — flag errors, Leviathan/doom events, victory.
4. `run_simulation` (seed rotates daily, cycles 20, bots 2) — flag any
   `problems`, stalled cycles, or victory before cycle 20.
5. `balance_report` (units) only when asked, or weekly: note overlay if active.

## Report format

One short digest, deduped against yesterday: status line first
(`STARFALL OK vX turn N` or `STARFALL FLAG: ...`), then only what changed.
Quiet hours 00:30–10:00 Pacific: log only, no notifications.
Escalate crashes/unreachable server to Karl via Home Assistant notify.

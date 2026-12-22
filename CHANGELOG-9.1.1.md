# STARFALL 9.1.1 — Code Review & Bug Squash

- Prevents overlapping Lite Empire LLM requests when turns resolve faster than inference.
- Discards stale strategic plans that arrive after the campaign has advanced beyond the configured decision window.
- Revalidates empire IDs against the live roster before applying a response, preventing plans for removed empires from being stored.
- Preserves deterministic autonomous empire behavior whenever Lite LLM planning is unavailable, delayed, disabled or rejected.
- Adds regression tests for in-flight request locking and stale-response rejection.
- Clarifies that Off disables LLM planning; deterministic empire simulation remains active.

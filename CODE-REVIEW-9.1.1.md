# STARFALL 9.1.1 — Code Review & Bug Check

## Scope
Reviewed the 9.1.0 release archive, with emphasis on the new asynchronous Lite Empire AI planner, server turn integration, settings UI, release metadata and regression coverage.

## Confirmed issue and fix
The LLM planner had no process-wide in-flight guard. If turns advanced faster than model inference, a later turn could start another request before the previous request completed. Late responses were also stamped with the then-current turn rather than the turn represented by their input snapshot. This could create overlapping work and allow stale strategic plans to be treated as current.

9.1.1 adds a single in-flight guard, records the input snapshot turn, rejects responses older than the configured decision window, and rechecks that each empire still exists before applying a plan. A `finally` block always releases the guard, including timeout and error paths.

## Verification performed
- `npm test`: 154 passed, 0 failed, 0 skipped.
- `node --check` on all project JavaScript files: passed.
- Inline JavaScript extracted from public HTML files: passed syntax checks.
- Python Home Assistant integration `compileall`: passed.
- ZIP archive integrity: passed after packaging.

## Not verified
- Docker image build: Docker CLI/daemon unavailable in this environment.
- Live Ollama inference on the Core i5 / 8 GB host.
- Live browser gameplay, NVIDIA Shield rendering, Android controller pairing, and Home Assistant runtime behavior.
- Full manual economy/diplomacy campaign balance over long simulations.

## Remaining review risks
- The 154 tests are primarily automated engine, server-contract and source/UI regression tests; they do not replace a full end-to-end playthrough.
- The visual AI setting remains reserved; Moondream is not part of turn-time perception.
- Strategic model output is intentionally limited to bounded focus and stance recommendations; it does not independently execute arbitrary game actions.

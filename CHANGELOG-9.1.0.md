# STARFALL 9.1.0 — Lite Empire Intelligence

- Adds optional Hybrid Lite LLM strategy for autonomous rival empires, using an OpenAI-compatible Ollama endpoint and `llama3.2:3b` by default.
- AI proposes only bounded strategic focuses (economy, research, military, diplomacy, exploration, logistics or balanced) and diplomatic posture. The deterministic simulation applies those focuses to actual resource, research, exploration, territorial and military development.
- LLM requests run asynchronously, at a configurable turn interval, with a short timeout. A failed, unavailable or disabled model never blocks turn resolution; deterministic empire behavior remains active.
- Game Master controls include mode, model, interval and timeout. `moondream:v2` can be configured as a reserved visual model; it is not loaded during ordinary turns because no image-perception gameplay pipeline is currently enabled.
- Designed for low-memory CPU-only Ollama hosts: one small text request at a time, default every four turns, 6.5-second timeout. Actual performance depends on model quantization and concurrent workloads.
- Existing campaign saves migrate additively. Preserve `data/` and `.env` during upgrades.

# Upgrade to STARFALL 9.1.0

1. Back up the existing `data/` directory and `.env`.
2. Replace application files with this release; do not overwrite or delete `data/` or `.env`.
3. Rebuild/restart with your existing Docker Compose deployment.
4. Open Game Master → AI Director. Set the OpenAI-compatible Ollama URL (normally `http://OLLAMA_HOST:11434/v1`), enable the connection, and leave the Lite model as `llama3.2:3b` for the older 8 GB host.
5. Select Hybrid mode. The default is one strategic request every four turns with a 6.5-second request timeout. Use Deterministic only or Off to disable model planning; the game simulation continues either way.
6. In Ollama, ensure `llama3.2:3b` is pulled on the configured Ollama host. `moondream:v2` is an optional future visual-analysis model and is not required for gameplay.

No campaign data or `.env` is included in the release archive.

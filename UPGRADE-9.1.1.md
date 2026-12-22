# Upgrade to STARFALL 9.1.1

1. Back up `data/` and `.env`.
2. Replace application files with this release, preserving `data/` and `.env`.
3. Rebuild and restart using the existing Docker Compose deployment.
4. Existing AI settings and campaigns migrate in place; no new model download is required.
5. Lite Empire AI remains optional. Deterministic empire simulation continues if the model is disabled or unavailable.

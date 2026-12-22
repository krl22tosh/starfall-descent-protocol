# STARFALL 8.1.1 — Packaging and Docker workflow correction

- Carries forward the 8.1.0 owned-unit AP/MP serialization fix and Empire/Intel panel-rendering safeguards.
- Corrects the release root directory name to match the release version.
- Replaces host-level npm upgrade instructions with Docker Compose-only instructions.
- Explicitly protects the existing `data/` bind mount and `.env` configuration during upgrades.

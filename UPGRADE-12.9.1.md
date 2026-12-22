# Upgrade to STARFALL 12.9.1

1. Back up your existing `data/` directory before replacing application files.
2. Extract this release over the existing STARFALL application directory.
3. Preserve your `.env` and `data/` files.
4. Rebuild and restart with `docker compose up -d --build`.

Existing campaigns migrate in place. The migration retains the existing Captain Ship even if it has already been destroyed, enforces one Captain Ship per civilization, and converts any legacy duplicate Captain Ship hulls into Commander Ships. Existing colonies, fleets, discoveries, technology, and campaign progress are preserved.

Destroyed Captain and Commander Ships remain in the fleet roster for revival. Revival becomes available after three cycles and requires a capital plus the displayed credits and crystals. Additional Commander Cruisers can be commissioned without a fixed count limit, subject to the Command Academy, technology, resources, and production time.

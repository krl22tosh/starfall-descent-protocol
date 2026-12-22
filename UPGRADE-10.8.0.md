# Upgrade to STARFALL 10.8.0

1. Back up your existing `data/` directory and `.env` file.
2. Extract this release over the existing STARFALL project directory.
3. Keep your existing `.env` and `data/` contents. Do not replace them with the archive placeholders.
4. Rebuild and start the container:

   ```bash
   docker compose up -d --build
   ```

5. Check `/healthz`; the reported version should be `10.8.0`.
6. Open `/play`, hard-refresh the browser, then open Intel to find Living Systems.

## Where to find the new systems
- **Tactical fleet battles:** select a fleet with a hostile contact within engagement distance and choose TACTICAL ENGAGEMENT. The TV displays the tactical field; player commands appear in the battle panel.
- **Espionage:** Intel → Living Systems → Espionage & Counterintelligence. You must have met the target faction.
- **Branching stories:** Intel → Living Systems → Branching Civilization Stories. New arcs unlock as the campaign advances.
- **Continuous economy:** Intel → Living Systems → Continuous Economy. Colony output accrues between command cycles; the Game Master pause also pauses this simulation.

The update does not reset existing campaigns. New system data is initialized when the server loads the save.

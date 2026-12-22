# STARFALL 11.0.0 — The Living Galaxy

## Living Worlds
- Additive, deterministic planetary profiles for existing and newly founded colonies.
- Climate, biome, native wildlife, environment, biodiversity, pollution and stability simulation.
- Population-driven visible district/stage progression: Frontier, City, Metropolis and Ecumenopolis.
- Owner-checked planetary development policies: balanced, ecological restoration, industrial acceleration and conservation.
- Ecological crisis and civil-unrest state tracking.

## Galactic Chronicle / Echoes of the First Age
- Persistent, deduplicated campaign timeline stored in the campaign save.
- Captures significant campaign log events and major milestones.
- Emergent narrative beats: first settlement, ancient traces, expanding frontier and the repeating signal.
- First major council decision: preserve the signal, answer it or remain silent, with distinct strategic rewards.
- Chronicle highlights surface on the shared TV display; detailed timeline and decision controls appear in player Intel.

## Visual Renaissance foundation
- Procedural 3D ship silhouettes now differ by functional class (scout/explorer, escort/frigate, capital ship, carrier/transport/colony support).
- Planet development cards use procedural planetary artwork with district silhouettes and live ecology metrics.
- Existing 2D fallback and low-power WebGL path are preserved.

## Compatibility
- Existing campaign schema is extended additively; existing colonies, fleets, saves and player tokens are retained.
- Browser `/play`, mobile browser `/mobile`, Android TV `/tv`, and browser TV `/browsertv` remain available.
- Native app and Android TV version metadata advanced to 11.0.0; APKs are not bundled.

## Verification
- Automated Node test suite: 247 passed, 0 failed.
- JavaScript syntax checks: passed.
- Runtime HTTP smoke test could not run because Express dependencies were not installed in the packaging environment; see release verification report.
- Physical device, visual browser matrix and Docker deployment tests have not been performed in this build environment.


## Multiplayer campaign integration (11.0 campaign update)
- Shared galaxy progression is now the campaign default. Major narrative acts unlock from shared galaxy milestones; player civilizations retain independent personal story flags and can advance at different rates.
- Added persistent campaign act state and a deduplicated shared campaign chronicle for act unlocks and player arrivals.
- Late-joining captains are assigned a distinct, unclaimed frontier system selected for distance from existing human starts, resource access and separation from hostile strongholds.
- Late joiners still begin with a flagship and settler convoy, not a free colony, and receive a briefing that explains the current shared era and prior events.
- Published multiplayer campaign state with act unlocks, frontier assignments, individual story progress and the late-join policy in the authoritative Socket.IO state payload.
- Existing saves migrate additively; no existing campaign, map, player token or colony is reset.

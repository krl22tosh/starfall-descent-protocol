# STARFALL 10.8.0 — Living Economy, Covert Operations & Cinematic Battles

## Fully animated tactical fleet encounters
- Tactical engagement is now accessible from the player map when a hostile fleet is within engagement distance.
- The TV battle board renders faction-colored ship silhouettes, pulsing shields, hull bars, interpolated movement and server-authoritative weapon tracers.
- The player command panel exposes brace, target selection, fire and tactical retreat controls.
- Tactical combat remains server-authoritative; the TV is a presentation surface, not the rules engine.

## Espionage and counterintelligence
- Added persistent agent assignments with Signals Intelligence, Industrial Sabotage, Technology Extraction and Covert Influence missions.
- Missions consume campaign resources, take real elapsed time, and can succeed or be exposed.
- Successful intelligence operations can reveal rival colonies/fleets, disrupt a rival installation, acquire technology, or improve relations.
- Exposed agents increase target counterintelligence, making later operations riskier.
- Agent experience and operation history persist with the campaign.

## Branching civilization storylines
- Added three multi-chapter campaign arcs: The Architect Echo, The Silent Exodus and The Exchange Ledger.
- Storylines unlock at campaign milestones and present choices with resource costs, rewards and branching outcomes.
- Decisions and completion state are saved in campaign data.

## Continuously simulated economy
- Colony production now accrues between command cycles on a low-frequency real-time server timer.
- Industrial, scientific, commercial, agricultural and cultural specializations affect output.
- Added bounded supply/demand market indicators and a persistent economic event ledger.
- The economy pauses when the Game Master pauses the campaign and uses a capped delta time to avoid catch-up spikes.

## Compatibility
- Existing campaign save, player identity, `.env` and `data/` layout are preserved.
- New economy, espionage and storyline fields initialize additively on existing saves.
- No new npm dependencies.

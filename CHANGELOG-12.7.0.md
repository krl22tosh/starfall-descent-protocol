# STARFALL 12.7.0 — The Living Cosmos: Convergence

This release advances the existing 11.1.0 campaign without resetting saves. It integrates the 12.0–12.7 roadmap as one persistent simulation layer.

## 12.0 Galactic Foundations
- Galactic Credits remain the primary currency; the resource catalogue now includes common, strategic and dimensional materials.
- Persistent per-civilization production ledgers and settlement-to-settlement logistics routes. Routes transfer finite stockpiles; resources are not silently shared empire-wide.
- Rare exploration perks are seeded on eligible unclaimed systems and remain attached to their map coordinates.

## 12.1 Living Cosmos
- Existing systems migrate into persistent stellar records; stars age and can transition through stellar phases.
- Supernova remnants can reveal Stellar Essence deposits and reshape system metadata.

## 12.2 Living Ecosystems
- Settlements acquire evolving ecosystem records with health, biomass and adaptation.
- Independent Leviathan lifeforms are seeded and migrate; discovery records their temperament rather than automatically treating them as enemies.

## 12.3 Dimensional Discovery
- The Umbral is a separate dimensional region, unlocked through research rather than ordinary map travel.
- Umbral gateway construction consumes credits and crystals; gateway stability and incursions persist.

## 12.4 Cosmic Mythology
- The Devouring and the Radiance are distinct influence tracks. Expeditions can study either force; neither is hard-coded as a simple good/evil alignment.
- Dimensional resource families include Voidglass, Abyssal Essence, Infernal Resonance, Umbral Crystals, Luminite, Genesis Matter and Stellar Essence.

## 12.5 Emergent Narrative
- A persistent Galactic Chronicle records stellar, dimensional, Leviathan, trade, crew and campaign milestones.
- Campaign acts advance from accumulated discoveries: Silent Frontier, Age of Empires, Ancient Network, The Awakening and The Convergence.

## 12.6 Characters and Companions
- Each captain receives a persistent three-member crew seed with individual roles, traits, bond, loyalty and progression.
- Support and challenge choices have different relationship and morale outcomes.

## 12.7 Convergence
- All systems tick as part of normal turn resolution and persist in campaign.json.
- New authenticated Socket.IO action `universe:action` supports dimensional research, gateway construction, cosmic alignment, trade routes and crew choices.
- Read-only `/api/universe` exposes the public simulation state; optional `playerId` includes that captain's crew profile.

## Compatibility and safety
- Additive migration only. Existing colonies, fleets, buildings, map coordinates, player tokens and campaign data are retained.
- No admin token was reintroduced. Existing `/play`, `/mobile`, `/tv`, `/browsertv`, `/app` and Home Assistant surfaces remain in place.
- New features are server-authoritative. AI narration cannot directly alter simulation values.

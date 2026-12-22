# STARFALL 11.1.0 — Settlement Economy & Hex Construction

## Settlement construction
- City buildings are placed on individual hexes inside the settlement's territory; one structure per hex.
- Building placement validates the target hex against its role: perimeter defenses, fertile-world agriculture, orbital-capable shipyards, and resource-specific installations.
- Building sites retain their exact coordinates and expose their role and upgrade stage to the client.
- Buildings have a base stage plus four upgrade stages (I–IV), retaining the existing five-level upgrade economy.

## Local settlement economy
- Every settlement records its own last-cycle production ledger.
- Building outputs remain attached to the settlement that generated them; empire resource totals aggregate those city outputs.
- Deposits inside the settlement's owned territory contribute matching local inputs: titanium supports alloys, helium supports credits, xenocrystal supports crystals/research, and rare earths support research/crystals.
- Refineries, data centers and markets gain additional output from matching nearby deposits; extractors add mapped deposits to the civilization stockpile.
- The City Planner displays the settlement's last-cycle output and connected deposit mix.

## Attributes and defense
- Existing building effects continue to modify settlement/empire attributes, production, research, diplomacy, population, repairs, recruitment and defensive capability.
- Perimeter placement is enforced for defense grids, bastions, batteries and heavy weapons.

## Compatibility
- Existing saves keep their current buildings and coordinates. Legacy districts without a recorded site remain manageable as legacy buildings.
- No save reset is required.

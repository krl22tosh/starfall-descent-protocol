# STARFALL 6.3.1 — Expedition Start & Defeat-State Hotfix

- Fixed a critical defeat-state bug: a new expedition intentionally starts with no colony, so an empty owned-colony list must not trigger civilization defeat before the first settlement.
- Defeat now triggers only after the player has founded a civilization and subsequently loses every owned colony.
- Early expedition saves are repaired when the captain flagship or Settler Convoy is missing. The repair restores both units at a safe system and keeps the starting fleet active.
- The opening five-cycle protection now also prevents ion-storm event damage to player fleets.
- Existing campaigns, map, player IDs, campaign data, and admin token are preserved.

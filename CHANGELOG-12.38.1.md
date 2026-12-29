# STARFALL 12.38.1 — Phone drawers, Leviathan camera + sprite

Karl's phone report on 12.38.0: "Pressing command and orders doesn't do
anything, the leviathan keeps refocusing my map to it during my turn, it
also looks really bad" (red square block).

- **COMMAND / ORDERS work**: the toast and advisor card layered over the
  top row were eating taps meant for the rail buttons. Rail buttons now
  sit above every floating card (z-index 70, 48px targets), the toast is
  click-through, the advisor card is height-capped, and opening a drawer
  clears HIDE HUD state instead of being hidden by it. COMMAND/ORDERS
  stay visible even in HIDE HUD.
- **Camera stays yours**: camera events (Leviathan roam, hostile
  movement, attacks) no longer pan/zoom the phone map or steal your
  selection during your turn. New **FOLLOW** toggle (off by default,
  remembered) opts back into event-follow. The one exception is the
  Leviathan's first awakening. Repeat event toasts throttle to 30s.
- **Leviathan looks like a monster**: its sprite was overflowing the
  atlas cell and clipping into a solid red square. Atlas bakes now fit
  inside the cell on a transparent background, the Leviathan is scaled
  to sit in its hex with a dark crimson body, spines and eye, and it
  carries a readable `✹ VOID LEVIATHAN · HP` label on the phone map.

# STARFALL 12.39.0 — One overlay at a time + X everywhere

Karl playtest review (cycles 8–12) + TV videos fix batch.

- **TV overlays no longer stack**: banner / tech unlock / achievement /
  cycle recap (Galactic Chronicle) share one queue — one compact card
  at a time, `+N MORE` indicator, auto-dismiss, ✕ / Back / Escape /
  click dismisses early. Queue pauses while council / surge / victory
  own the screen. Council and surge cards get a local ✕ hide.
  Chronicle ticker capped at 3 lines, fades faster; hidden <900px.
- **X on every menu/panel (phone)**: sheet (top-right, backdrop click,
  Escape), tutorial, surge hide (keeps running), battle panel,
  council, diplomacy notice, salvage cache — joining rail drawers,
  location actions, narrator and advisor which already had ✕.
- **Fleet labels declutter**: phone labels deferred with priority,
  stagger rows before hiding, cap 8 under 520px, names truncated;
  TV label manager tries staggered rows before dropping, cap 16
  under 900px wide.
- **Reactor/surge single instruction**: canvas how-to is the one
  instruction; duplicated description hidden while the game runs,
  compact prompt/timer spacing.
- **GM console**: build pill reads live version from `/healthz`
  (was hardcoded 12.16.0); roster auto-loads with retry + 30s
  refresh (was empty until manual refresh).
- **First-turn guidance**: compact map strip (cycles 1–3 / no city):
  select Settler → SETTLE hex → FOUND SETTLEMENT → END TURN, ✕ to
  dismiss. Map readability via compact overlays above.
- **Shield minimap cursor trap fixed**: D-pad focus on the minimap no
  longer swallows arrows. Arrows leave to the rail; OK enters explicit
  aim mode (red outline, "AIMING — OK JUMP · BACK EXIT"), arrows aim,
  OK jumps and exits, Back/Escape exits aim. Native Back now escapes
  in-page focus/overlays before leaving to the setup screen.

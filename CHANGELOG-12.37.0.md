# STARFALL 12.37.0 — Declutter, fog, multi-select

Karl's batch B (2026-12-28): menus hideable via buttons/sidebars, map maximal.

## Player (phone / tablet / browser)

- Both sidebars are now slide-in/slide-out drawers, **collapsed by default at
  every width**; the map fills the screen underneath. COMMAND / ORDERS buttons
  toggle them; every drawer has a 44px exit X (also Escape).
- Advisor is a compact card at the **top-right**, hideable with its X and
  reopened from the ✦ ADVISOR chip.
- **UNIT CMD button underneath GUIDE** opens the selected-unit slide-in.
  Selecting a unit (map tap, advisor, next-idle) auto-opens that slide-in
  with its orders. Selecting a city opens the same slide-in with production,
  city planner, and a **research option** (current project + quick-select).
- **HIDE HUD** hides every floating menu (advisor, minimap cluster, legend,
  drawer buttons, map tools except the toggle) for a maximal map.
- **Multi-unit select**: UNIT CMD → MULTI-SELECT (or shift-click), tap your
  units to build a gold-ringed group, tap a destination hex, then
  MOVE GROUP / PLOT GROUP (drawer buttons or location menu).

## Fog

- Fog is **black space with stars** on phone and TV: anything not currently
  visible — unexplored or explored-but-dark — renders opaque black with
  deterministic stars. No grey/green wash, no galaxy silhouette, no terrain,
  territory, districts, colonies, strongholds, labels or 3D entities leaking
  through fog.

## TV (Shield / projector / browser)

- **Join QR banners removed** (JOIN THE CREW / PLAYER + GM). Click-button
  join kept: the JOIN rail button opens the join overlay on demand (X or
  Back closes); it only auto-shows before anyone has joined.
- **DECK works**: the deck root was missing from the Shield TV page.
  DECK opens the information deck, pressing again cycles views, X/Back
  closes. Collapsed by default so the map stays hero.
- **DETAIL actually switches diorama/flat** on phone, tablet and TV.
  Tier/quality now set defaults and performance caps only; they no longer
  veto the player's choice. DETAIL is also in the TV DISPLAY panel, and the
  phone DETAIL button lives in the map button column. (Phone 3D init also
  fixed: the map wrapper had no `id="mapwrap"`, and device-profile.js was
  not loaded on the player page.)
- **HIDE HUD** rail button hides top bar, narration/ticker, minimap cluster,
  legend, badges, display panel and deck. Display panel gained an X.

## Group movement (server-validated)

- New `groupMove` action (`mode: move|plot`, 2–12 units). The server
  validates ownership, operational state, destination and routes, and
  assigns each unit a **distinct formation hex around the target** — the
  one-unit-per-hex rule still holds, so the group converges on the hex
  instead of stacking on it. Nothing applies unless every unit validates.
  MOVE spends current MP on the first leg; PLOT sets standing path orders.

## Notes

- Based on main at 12.36.4; rebase after 12.36.5 (TV build fix) merges.
- Combat/turret overhaul is the separate 12.38.0 follow-up, not in this PR.

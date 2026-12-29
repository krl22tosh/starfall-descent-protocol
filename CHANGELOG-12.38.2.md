# STARFALL 12.38.2 — Phone drawers on-screen + portrait layout lanes

Karl's phone report on 12.38.1 (412×915 screenshots): minimap overlays
buttons, COMMAND and ORDERS still show nothing on tap, right rail
UNIT CMD/FOLLOW clipped, ADVISOR overlaps ZOOM.

- **Root cause found (not tap interception):** the tap always landed.
  Tapping COMMAND added `.mobile-open`, flipped `visibility:visible`
  and cleared `inert` — but the drawer stayed off-canvas, because the
  closed-state rules are ID selectors
  (`#leftRail{transform:translateX(-110%)}`) and outrank the
  class-level open rule (`.command-rail.mobile-open{transform:
  translateX(0)}`). The open transform never won, at any width, on
  every surface. Verified live headless at 412×915 before the fix:
  after a real touch tap the left drawer sat at x=-399 and the right
  at x=+448 with its content fully rendered. The open state is now
  stated at ID specificity (`#leftRail.mobile-open` /
  `#rightRail.mobile-open`), so COMMAND, ORDERS and UNIT CMD slide
  on-screen. 12.38.1's z-index/toast/HIDE-HUD fixes stay.
- **Phone portrait lanes (≤650px):** every floating control gets its
  own lane. COMMAND/ORDERS top-left; the right rail (FULL, ZOOM,
  MY FLEET, FX, GUIDE, UNIT CMD, DETAIL, FOLLOW, HIDE HUD) is one
  66px column with wrapping labels — no more 78px min-width clipping —
  and scrolls within the space above the minimap instead of running
  underneath it. The ADVISOR card sits below the COMMAND row with its
  right edge 8px short of the rail, so it no longer covers ZOOM
  IN/OUT or MY FLEET; its hide/reopen chip clears the rail too.
- **Minimap shrunk 148px → 104px** bottom-right with a label that
  fits (`UNIVERSE · TAP`); the legend's width reserves that corner,
  so MOVE/TARGET/PLANET/TRADE LANE/HAZARD never slide under it, and
  it clears FOLLOW/HIDE HUD. The floating FULL SCREEN pill no longer
  hides the header TURN/LV bar in-game on phones (the rail's FULL
  button covers it; the pill stays on the join screen).
- **Sibling audit, live headless touch taps at 412×915** (app, mobile
  and browser surfaces, 40/40 checks each): COMMAND and ORDERS open
  visible drawers with content and close via ✕, UNIT CMD opens the
  right drawer, GUIDE opens its sheet, FOLLOW toggles on/off,
  ADVISOR hides/reopens, HIDE HUD hides the cards while COMMAND
  still opens, and no control overlaps another. DETAIL is reachable
  in the rail (disabled only when WebGL is unavailable, as in the
  headless test browser).

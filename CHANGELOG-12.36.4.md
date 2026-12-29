# STARFALL 12.36.4 — Shield TV remote + layout (Karl, 2026-12-28)

- TV app WebView now uses wide viewport at text zoom 100: it laid out at
  ~980 CSS px and stretched over the panel (grainy, HUD out of place).
- TV app loads the explicit /tv shared-screen route.
- Remote: rail menu is focused on load; D-pad walks rail/minimap/display
  panel deterministically, OK selects, Escape/Back closes the panel.
  Visible gold focus ring on :focus (not only :focus-visible).
- MENU/SETTINGS/GUIDE/INFO keys all reveal the native radio/server bar
  (some Shield remotes have no MENU key).
- 3D diorama overlay tilt removed: screen-space tilt compressed/shifted
  the overlay against the 2D stage; prisms align hex-for-hex now.

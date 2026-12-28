# STARFALL 12.36.1 — phone map scale + expedition intro under Intel

Karl on 12.36.0: "The map is not big enough on the phone app, the new
ships sprites are huge" and the YOUR EXPEDITION intro block could live
under Intel for more map space.

- Default phone hex now fills the screen width: 55px radius / 96px wide
  at 412x915 CSS (was stuck at 40px radius / 69px wide — resize() sizing
  was guarded by !view.centered but centerOn() ran first).
- Ship sprites scaled to hex: model radius 0.40x hex before per-class
  scale (was 0.63x). Destroyer 44px across (46% of hex width, was 51px /
  73%); scout 35px, dreadnought 69px, leviathan 84px (fits its hex).
  TV couch sizes unchanged.
- Pinch/wheel/button zoom ceiling 78 -> 96; minimap jump lands at phone
  galaxy zoom instead of hex 30.
- YOUR EXPEDITION · NO CITY YET intro moved from above the map into the
  INTEL tab; same show/hide rule (until first city).

Version 12.36.1 / versionCode 12361, server + both apps. Karl merges.

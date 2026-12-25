# STARFALL 12.27.1 — Advisor Names the Building, Cost + Shortfall

Karl's phone screenshot: the advisor card said "Expand scientific
capacity / Research infrastructure accelerates technology…" with an
OPEN COLONIES button, and he couldn't figure out what to do. He had
39 alloys; a Research Lab costs 50 — he was 11 alloys short with no
way to know.

## Advisor building cards
- Science card is now "Build a Research Lab" and its body names the
  benefit (+4 research per turn), exact cost (50 alloys, 10 crystals,
  40 credits), affordability ("You need 11 more alloys." / "You can
  afford it now."), and where: OPEN COLONIES → OPEN CITY PLANNER →
  place the Research Lab district.
- Same treatment for the Shipyard and Planetary Barracks cards.
- Card ids, priorities, and tabs unchanged. Advisor costs are tied to
  engine BUILD by a regression test so they cannot drift.

## Versions
- Server + Android phone + Android TV: 12.27.1 (versionCode 12271).
  Merging triggers fresh GitHub-compiled APK artifacts.

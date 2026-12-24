# STARFALL 12.25.0 — First Voyage

Design intent (Karl, 2026-12-23): fix the boot break and the silent
ENGAGE failure found after 12.24, and make the game welcoming for a
first-time captain — Quick Play offered at join instead of only in the
GM console, and the ignorable systems looking ignorable early.
Human-led, AI-assisted: Karl set the direction and reviews/merges;
implementation and playtesting were done with AI assistance.

## Boot fix — the server starts again
- The 12.24 DirectCastTV broadcast feed shipped a double-escaped
  regular expression in `server.js` (`/^https?:\\\/\\\//i`), a
  SyntaxError that prevented the server from booting at all. It is now
  the intended `/^https?:\/\//i` stream-URL check.
- The boot/parse regression test now parse-checks `server.js`
  explicitly (plus every root module and `public/play.js`), so an
  entry-point syntax error cannot ship silently again.

## ENGAGE actually attacks
- ENGAGE standing orders resolve during turn resolution, when
  `g.resolving` is true — and their auto-attack called the same
  `act()` path players use, which throws "The galaxy is moving" during
  resolution. The throw was silently swallowed, so ENGAGE units closed
  with their target and then never fired.
- `act()` now takes a server-internal options argument; a standing
  order's attack is the one action allowed through during resolution.
  Socket handlers never pass that argument, so a client cannot spoof
  it through the action payload, and manual player actions during
  resolution stay blocked exactly as before.
- A failed ENGAGE auto-attack is no longer silent: it is logged to the
  server console and the ship's log with the reason, and the unit
  holds position and retries next cycle.

## First Voyage — Quick Play at join
- The join screen now offers a campaign choice before LAUNCH:
  **First Voyage · Quick Play** (recommended for a first game —
  shorter campaign, faster research, the Signal wakes on cycle 30)
  or the **Standard Campaign** (Signal on cycle 45).
- The server honors the choice only for a fresh campaign (nobody has
  joined yet, cycle 1), starting that campaign in the chosen mode. It
  can never restart a campaign other captains are already playing;
  joining a campaign already underway says so on the join screen and
  joins it as-is. The GM console's quick/standard controls are
  unchanged.

## Ignorable systems look ignorable early
- Until cycle 10 or first contact with another power, whichever comes
  first, the Contracts, Expeditions & Logistics, and Galactic Threats
  sections of the Intel tab collapse behind a "WHEN YOU'RE READY ·
  optional for now, tap to open" summary instead of demanding
  attention. An active contract, active expeditions/convoys, distress
  calls, and any threat that is actually emerging stay fully visible.
- Diplomacy gets the same treatment: the EMPIRE → DIPLO tab is badged
  "· LATER" and its panel header reads "WHEN YOU'RE READY · safe to
  ignore until first contact" during the same early window. Nothing
  is removed or locked — everything is one tap away, it just stops
  shouting at a captain who is still founding their first colony.

## Tests
New `test/12-25-boot-engage-first-voyage.test.js` (4 tests):
`server.js` (and every root module) parse-checks; an ENGAGE order
driven through the real resolution path (`g.resolving` set the way the
server sets it, then `Turn.resolveTurn`) drops the target's hull,
while manual attacks during resolution — including a spoofed
standing-order flag in the payload — stay blocked; First Voyage is
offered at join, carried in the join emit, honored only for a fresh
campaign, and quick mode is real engine state (mode, doom cycle,
public state); the early-game collapsing/badging is wired for
contracts, expeditions, threats, and diplomacy. The ENGAGE test
fails on the pre-fix code (target hull unchanged at 500) and passes
after.

## TV shared view repaired (merged with the 12.24.1 broadcast stack)
- `public/tv.js` shipped a SyntaxError in 12.24.1: a collapsed line
  put the shadowBlur choke-point block's closing brace inside a `//`
  comment, so the script died on load and `/`, `/tv`, and
  `/browsertv` served HTML that never rendered live state. The
  comment and the code it swallowed are separate lines again; the
  broadcast state feed itself was healthy throughout.
- The parse regression test now covers **every** `public/*.js`
  file, not just `play.js`, so a dead shared-view script cannot
  merge silently again.
- This branch was merged up to current main (12.24.1 Galactic
  Network broadcast renderer) before landing, keeping both the
  broadcast stack and the 12.25 changes; the newer
  `Broadcast.normalizeHttpUrl` stream-URL handling supersedes the
  original regex boot fix.
- Updated the stale 10.14 audio test that still asserted the
  `enableSound` overlay Karl deliberately removed in 12.24.1; it
  now asserts the blocking gate stays gone.

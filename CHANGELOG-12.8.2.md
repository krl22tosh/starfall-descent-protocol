# STARFALL 12.8.2 — Field-test fixes

- **Phone browser:** the character / civilization creator could not be scrolled on phone-width screens (the compact layout set `overflow:hidden`). The join screen now scrolls.
- **Shield / Android TV:** pressing OK on "Enable STARFALL audio" did nothing because the radio bar owned remote focus. Remote keys now go to the game page; MENU shows/hides the radio and server bar (UP also closes it).
- **Phone app:** startup no longer depends on Android 11+ window-inset APIs, and any crash is saved and shown on the next launch as selectable text, so it can be reported precisely.
- Version 12.8.2; both APKs rebuilt and re-signed.

# STARFALL 12.37.1 — TV build fix

Android TV app would not compile on 12.37.0: `illegal start of expression`
at `toggleRadio()` (`MainActivity.java:338`).

## Fix

- **Comment-swallowed remote branch**: the MENU / SETTINGS / GUIDE / INFO
  handler in `dispatchKeyEvent` sat after a `//` comment on the same line,
  so its body and closing brace were commented out and `dispatchKeyEvent`
  never closed — making the following `toggleRadio()` definition illegal.
  The comment now sits on its own lines and the branch is real code again:
  MENU, SETTINGS, GUIDE or INFO (Shield remotes have no MENU key on some
  models) reveal the radio / server bar with focus, or hide it if visible.
- **Sibling swallow restored**: the WebSettings line had the same pattern —
  `setOffscreenPreRaster`, `setAllowFileAccess`, `setAllowContentAccess`,
  `setAllowFileAccessFromFileURLs` and `setAllowUniversalAccessFromFileURLs`
  were dead code after a `//` comment. They run again.
- **Guard test** (`test/12-37-1-tv-build-fix.test.js`): exactly one
  `toggleRadio` definition, `dispatchKeyEvent` closes before it, the four
  keys reveal/hide the bar, the WebSettings calls are live, and no `//`
  comment in either app's `MainActivity` contains code (`;`, braces,
  `if (`, `return`, or a call) after it.

## Notes

- Version bump only otherwise: server + both apps 12.37.1, versionCode 12371.
- No gameplay, server-route, or web UI changes.

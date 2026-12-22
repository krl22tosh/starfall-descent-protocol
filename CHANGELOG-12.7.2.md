# STARFALL 12.7.2 — Full-screen controls

- Added a persistent document-level Full Screen / Exit Full Screen control to the shared player page used by `/play` and `/mobile`.
- Uses the browser Fullscreen API with hidden navigation UI where supported.
- Includes a viewport-locked fallback for mobile browsers that do not expose the Fullscreen API (notably some iOS browser configurations).
- Keeps the existing map-only fullscreen control separate.
- Preserves server-authoritative gameplay, routes, saves and mobile controller behavior.

## Notes

Browser chrome can only be hidden when the browser permits fullscreen or when the site is installed as a PWA; the fallback maximizes the web content but cannot force the browser to hide its own address/navigation bars.

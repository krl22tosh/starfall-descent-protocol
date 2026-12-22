# Upgrade to 10.15.0

1. Back up the existing STARFALL data directory and `.env` before replacing application files.
2. Deploy the application files using the existing Docker Compose workflow; do not replace the persistent data volume.
3. Open `/mobile` on a phone to use the browser controller.
4. Open `/browsertv` in a television browser (Chrome/Chromium or a browser on a connected mini-PC) for the shared-screen view.
5. Existing routes remain: `/play` desktop browser, `/app` Android app entry, `/tv` Android TV display, and `/gm` Game Master console.

The player join QR now opens `/mobile`; the Android app QR remains separate. Existing campaign saves and environment settings are preserved when the deployment keeps the current data volume and `.env`.

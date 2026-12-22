# Upgrade to 10.13.0

1. Stop the existing STARFALL container.
2. Preserve the existing `data/` directory and `.env` file.
3. Replace the application files with this release.
4. Rebuild/recreate using the existing Docker Compose project and environment.
5. Open `/tv` on the shared display and press OK once on the remote to activate narration, music and effects.
6. Open `/app` on Android; it now opens the command interface directly without an iframe. `/play` remains the normal browser entry point.

The server migrates legacy audio settings in memory and restores voice narration as the default. All other audio provider settings and volumes are retained. Campaign data is not reset.

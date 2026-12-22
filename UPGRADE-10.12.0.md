# Upgrade to 10.12.0

1. Back up your existing `data/` directory and `.env` before replacing application files.
2. Replace the application source with this release while preserving `data/`, `.env`, and existing Docker volumes.
3. Rebuild/restart through your existing Docker deployment workflow.
4. On first startup, `livingFrontier` is added to the current campaign save without resetting the campaign.

The release does not require new environment variables or manual npm commands.

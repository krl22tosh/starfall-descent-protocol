# Upgrade to STARFALL 10.14.0

1. Stop the existing STARFALL Docker stack using your normal Compose workflow.
2. Back up the existing `data/` directory and `.env` file.
3. Replace the application source with this release while preserving `data/`, `.env`, and any mounted media or user assets.
4. Rebuild/recreate through Docker Compose so the updated server code is loaded.
5. Open the browser player, Android app and Android TV client and inspect the Research Directorate and Galactopedia.

No campaign reset is required. New technologies are available to research in existing campaigns; the new production designs appear when their prerequisite technology is researched. The app source version is updated, but signed APKs are not included unless separately built and signed for your device environment.

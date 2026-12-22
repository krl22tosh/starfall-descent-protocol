# Upgrade to 12.13.0

Replace the previous server/browser application files with this release and restart STARFALL. Existing campaign saves are compatible: missing unique-claim arrays are initialized automatically, and existing pity counters are preserved. Pity thresholds are computed from the current campaign turn, so no save migration is required.

Android and Android TV application files and compiled APKs are unchanged. Existing clients continue connecting through the existing game API and socket protocol.

# STARFALL 12.16.2 — Stability & Release Integrity

This release consolidates the 12.16.2 version metadata and adds conservative HTTP response hardening. It preserves the existing GM access model exactly as requested.

## Changes

- `package.json` remains the single source of truth for the release version.
- `/healthz` now reads the version dynamically from `package.json`, avoiding another hard-coded version value.
- Telemetry continues to report the package version.
- Express no longer advertises its framework version through `X-Powered-By`.
- Added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Permitted-Cross-Domain-Policies: none`.
- Added regression tests for release metadata and HTTP headers.

## Explicitly unchanged

- GM routes, GM access, GM authentication/token behavior, and CORS configuration.
- Campaign save format and existing player/campaign data.
- Server-authoritative simulation and existing multiplayer protocols.
- Browser, Android, and Android TV client protocols and compiled APKs.

## Verification status

The new regression tests are committed but were not executed in this GitHub editing session. Full Node tests, bot playtest, fuzzing, Docker startup, browser/device testing, and Shield verification remain pending.

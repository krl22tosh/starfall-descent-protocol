# STARFALL 12.27.0 — Android Apps Refresh + GitHub-Compiled APKs

Karl's request: check the Android phone app and Android TV app, make sure
they're up to date and work well with the server, and have GitHub compile
the APKs. Both apps were still 12.14.0 against server 12.26.1.

## GitHub compiles the APKs

- New `.github/workflows/android-apks.yml`: builds both apps on GitHub
  (free, public repo) on pushes to main, PRs touching the Android trees,
  and manual dispatch. APKs land as versioned artifacts
  (`STARFALL-Android-12.27.0-debug`, `STARFALL-AndroidTV-12.27.0-debug`)
  with SHA-256 checksums, kept 90 days.
- Signing: CI debug APKs use GitHub's ephemeral debug key, so installing
  one over a differently-signed build (e.g. the earlier Muse-built
  projector install) needs an uninstall first. Optional stable signing is
  wired: add `STARFALL_KEYSTORE_BASE64`, `STARFALL_KEYSTORE_PASSWORD`,
  `STARFALL_KEY_ALIAS`, `STARFALL_KEY_PASSWORD` as Actions secrets and CI
  signs with that key instead. No keystore/password is committed.
- `scripts/install-tv-apks.ps1`: ADB-installs the TV APK to the NVIDIA
  Shield (192.168.1.180:5555) and HY300 Pro projector (192.168.1.138:5555),
  explains signature mismatches and only uninstalls on explicit
  confirmation, then launches the app. Server address stays
  http://192.168.1.182:8090.

## Android TV app (12.27.0, versionCode 12270)

- Music/narration no longer wait for a remote press inside the app: the
  page auto-unlocks audio when the `StarfallNative` bridge is present
  (plain browsers keep the 12.26.1 sound pill).
- Setup screen renamed "STARFALL · ANDROID TV" (was NVIDIA SHIELD — Karl
  runs both a Shield and the projector).
- Server-unreachable screen now offers OK-to-retry (and tap), plus
  HTTP-error handling; crash reporter parity with the phone app;
  unnecessary `WAKE_LOCK` permission dropped (keep-screen-on flag covers
  it); WebView file/content access explicitly disabled.

## Android phone app (12.27.0, versionCode 12270)

- Screen stays on during play; WebView file/content access explicitly
  disabled; HTTP errors return to setup with an explanation instead of a
  blank page. Address entry/persistence unchanged.

## Server

- `/get-android-app` and `/get-android-tv-app` no longer redirect to web
  pages when no APK is bundled (that fed HTML to installers). They serve a
  dropped-in `public/` or `dist/` APK when present, otherwise an honest
  404 pointing at the GitHub Actions artifacts.
- App READMEs corrected (no more fictional bundled 12.8.2 APK).
- `scripts/build-apk-cli.sh`: removed the hardcoded signing password
  (now `STARFALL_KS_PASS` / `STARFALL_KEY_PASS` env vars) and the stale
  hardcoded version (reads `package.json`). Rotate that keystore password
  if the key is used anywhere — it was in a public repo.

Validation note: full suite 459 tests, 457 pass / 0 fail / 2 skipped
locally and from a fresh clone of the PR branch. The first two CI
validation runs failed at `npm test` (known parallel-load flake in this
suite; main is green) — retriggered to confirm.

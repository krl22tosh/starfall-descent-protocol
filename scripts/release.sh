#!/usr/bin/env bash
# STARFALL one-command release: tests -> bot playtest -> both APKs -> checksums -> zip.
# Usage: scripts/release.sh [output-dir]      (needs: node, npm, java/javac, aapt, zipalign, apksigner, dx, android.jar)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-release-out}"
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"   # absolute, so every step below can use it from any directory
VERSION="$(node -p "require('./package.json').version")"
ANDROID_JAR="${ANDROID_JAR:-/usr/share/java/com.android.android-23.jar}"
[ -f "$ANDROID_JAR" ] || { echo "ANDROID_JAR not found at $ANDROID_JAR (set ANDROID_JAR=/path/to/android.jar)"; exit 1; }
export ANDROID_JAR
echo "==> STARFALL $VERSION release"
echo "==> 1/5 building APKs"
mkdir -p dist; rm -f dist/*.idsig
bash scripts/build-apk-cli.sh android   com.starfalldescent.app "dist/STARFALL-Android-$VERSION.apk"
bash scripts/build-apk-cli.sh androidtv com.starfalldescent.tv  "dist/STARFALL-AndroidTV-$VERSION.apk"
rm -f dist/*.idsig
for f in dist/STARFALL-Android-$VERSION.apk dist/STARFALL-AndroidTV-$VERSION.apk; do apksigner verify "$f" && echo "    signature OK: $f"; done
cp "dist/STARFALL-Android-$VERSION.apk"   public/starfall-android.apk
cp "dist/STARFALL-AndroidTV-$VERSION.apk" public/starfall-android-tv.apk
echo "==> 2/5 unit and regression tests (the suite also checks the APKs built above)"; npm test --silent
echo "==> 3/5 bot playtest";            node scripts/playtest.js 2 30 2 --quiet
echo "==> 4/5 checksums"
( cd dist && sha256sum "STARFALL-Android-$VERSION.apk" "STARFALL-AndroidTV-$VERSION.apk" | tee "$OUT/SHA256SUMS.txt" )
cat > dist/README.md <<DOC
# STARFALL $VERSION — APK build outputs

| File | App | Package | Install on |
| --- | --- | --- | --- |
| \`STARFALL-Android-$VERSION.apk\` | Phone / tablet Command App | \`com.starfalldescent.app\` | Android 6.0+ (API 23) |
| \`STARFALL-AndroidTV-$VERSION.apk\` | Shared-screen TV theatre | \`com.starfalldescent.tv\` | Android TV / NVIDIA Shield (API 23+) |

Signed with \`starfall-debug.keystore\` (alias \`starfall\`), the same key as earlier builds, so they update existing installs in place. Copies are served by the game server at \`/get-android-app\` and \`/get-android-tv-app\`. Both apps are WebView clients, so gameplay changes arrive by redeploying the server.

SHA-256
\`\`\`
$(cd dist && sha256sum "STARFALL-Android-$VERSION.apk" "STARFALL-AndroidTV-$VERSION.apk")
\`\`\`
DOC
echo "==> 5/5 packaging"
NAME="STARFALL_Descent_Protocol_v${VERSION//./_}"
TMP="$(mktemp -d)"; mkdir -p "$TMP/$NAME"
tar --exclude=node_modules --exclude=.git --exclude=./data --exclude="./$(basename "$OUT")" -cf - . | tar -xf - -C "$TMP/$NAME"
( cd "$TMP" && zip -qr "$OUT/$NAME.zip" "$NAME" )
cp "dist/STARFALL-Android-$VERSION.apk" "dist/STARFALL-AndroidTV-$VERSION.apk" "$OUT/"
rm -rf "$TMP"
echo "==> done. Artifacts in $OUT/"; ls -la "$OUT"

#!/bin/bash
# usage: build_apk.sh <module-dir> <package> <out.apk>
set -euo pipefail
MOD=$1; PKG=$2; OUT=$3
BT=${BT:-/usr/lib/android-sdk/build-tools/debian}
JAR=${ANDROID_JAR:?set ANDROID_JAR to an android.jar (API 34 or newer)}
KS=${KS:-dist/starfall-debug.keystore}
W=$(mktemp -d); trap 'rm -rf $W' EXIT
VN=$(node -p "require('./package.json').version" 2>/dev/null || echo 12.27.0)
VC=$(echo "$VN" | awk -F. '{print $1*1000+$2*10+$3}')
mkdir -p $W/gen $W/classes
# manifest needs an explicit package for aapt (Gradle injects it from the namespace)
sed "s|<manifest |<manifest package=\"$PKG\" |" $MOD/app/src/main/AndroidManifest.xml > $W/AndroidManifest.xml
aapt package -f -M $W/AndroidManifest.xml -S $MOD/app/src/main/res -I $JAR -J $W/gen -F $W/base.apk \
  --min-sdk-version 23 --target-sdk-version 35 --version-code $VC --version-name $VN --auto-add-overlay
SRC=$(find $MOD/app/src/main/java -name '*.java'; find $W/gen -name '*.java')
javac -Xlint:-options --release 8 -encoding UTF-8 -cp $JAR -d $W/classes $SRC
$BT/dx --dex --min-sdk-version=23 --output=$W/classes.dex $W/classes
(cd $W && aapt add base.apk classes.dex >/dev/null)
zipalign -f -p 4 $W/base.apk $W/aligned.apk
apksigner sign --ks $KS --ks-pass "pass:${STARFALL_KS_PASS:?set STARFALL_KS_PASS (never commit it)}" --key-pass "pass:${STARFALL_KEY_PASS:-$STARFALL_KS_PASS}" --ks-key-alias starfall --v1-signing-enabled true --v2-signing-enabled true --out $OUT $W/aligned.apk
apksigner verify --verbose $OUT | head -6

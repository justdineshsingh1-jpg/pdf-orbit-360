#!/bin/bash
: "${JARVIS_KS_PASS:?set JARVIS_KS_PASS to your keystore password}"
set -eo pipefail
cd "$(dirname "$0")"
A=/workspace/work/android; export JAVA_HOME=$A/jdk-17.0.21.1+2; export PATH=$JAVA_HOME/bin:$PATH
AJ=$A/sdkp/android-34/android.jar; D8=$A/sdkb/android-14/lib/d8.jar
rm -rf build && mkdir -p build/gen build/classes build/dex
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I $AJ
javac --release 11 -nowarn -classpath $AJ -d build/classes $(find src build/gen -name '*.java') 2>&1 | grep -v "warning:" || true
java -cp $D8 com.android.tools.r8.D8 --release --min-api 26 --lib $AJ --output build/dex $(find build/classes -name '*.class')
aapt package -f -M AndroidManifest.xml -S res -I $AJ -F build/unsigned.apk
(cd build/dex && aapt add ../unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
[ -f ../app/jarvis.keystore ] || keytool -genkeypair -keystore ../app/jarvis.keystore -alias jarvis -keyalg RSA -keysize 2048 -validity 10000 -storepass "$JARVIS_KS_PASS" -keypass "$JARVIS_KS_PASS" -dname "CN=JARVIS, O=Dinesh, C=IN" >/dev/null 2>&1
apksigner sign --ks ../app/jarvis.keystore --ks-pass pass:env:JARVIS_KS_PASS --key-pass pass:env:JARVIS_KS_PASS --out build/JARVIS-AutoSend.apk build/aligned.apk
apksigner verify --print-certs build/JARVIS-AutoSend.apk | head -2
ls -la build/JARVIS-AutoSend.apk

#!/bin/sh
# Construeix i signa giny.apk. Cal: apt install aapt apksigner dalvik-exchange zipalign libandroid-23-java
# Ús: CLAU=clau.p12 CONTRASENYA=fitxer ./construeix.sh   (la clau no és al repositori)
set -e; cd "$(dirname "$0")"; J=$(ls /usr/lib/android-sdk/platforms/android-23/android.jar); O=$(mktemp -d)
aapt package -f -m -J "$O" -M AndroidManifest.xml -S res -I "$J" -F "$O/a.apk"
mkdir "$O/c" "$O/s"; javac -nowarn -source 8 -target 8 -bootclasspath "$J" -d "$O/s" stubs/java/util/Base64.java
javac -nowarn -source 8 -target 8 -encoding UTF-8 -bootclasspath "$J:$O/s" -d "$O/c" $(find src "$O" -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output="$O/classes.dex" "$O/c"
(cd "$O" && aapt add a.apk classes.dex >/dev/null); zipalign -f 4 "$O/a.apk" "$O/b.apk"
apksigner sign --ks "$CLAU" --ks-type PKCS12 --ks-pass "file:$CONTRASENYA" --out ../giny.apk "$O/b.apk"; rm -rf "$O" ../giny.apk.idsig; apksigner verify --verbose ../giny.apk | head -4

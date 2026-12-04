#!/bin/sh
# Construit les installateurs proposés dans Paramètres (à lancer sur un Mac, hors Docker sauf Windows) :
#   public/downloads/passerelle-nfc-macos.pkg (universel Intel / Apple Silicon, macOS 13+)
#   public/downloads/passerelle-nfc-windows.exe (64 bits, auto-installable)
# Les paquets ne sont pas signés par un compte développeur : macOS et Windows avertissent à l'ouverture.
set -eu
export COPYFILE_DISABLE=1 # pas de fichiers `._*` dans le paquet
cd "$(dirname "$0")/../.."
SRC=tools/nfc-bridge
OUT=public/downloads
W=data/nfc-bridge/package
rm -rf "$W"
APP="$W/root/Passerelle NFC TE018.app"
mkdir -p "$APP/Contents/MacOS" "$W/scripts" "$OUT"
for arch in arm64 x86_64; do
  xcrun clang -O2 -Wall -target "$arch-apple-macos13" -c $SRC/pcsc.c -o "$W/pcsc-$arch.o"
  xcrun swiftc -O -target "$arch-apple-macos13" -import-objc-header $SRC/pcsc.h $SRC/main.swift "$W/pcsc-$arch.o" \
    -framework PCSC -o "$W/bridge-$arch"
done
lipo -create "$W/bridge-arm64" "$W/bridge-x86_64" -output "$APP/Contents/MacOS/nfc-bridge"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>be.te018.passerelle-nfc</string>
<key>CFBundleName</key><string>Passerelle NFC TE018</string>
<key>CFBundleExecutable</key><string>nfc-bridge</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.2</string>
<key>CFBundleVersion</key><string>3</string>
<key>CFBundleURLTypes</key><array><dict>
  <key>CFBundleURLName</key><string>Appairage de la passerelle NFC TE018</string>
  <key>CFBundleURLSchemes</key><array><string>scoutwallet-bridge</string></array>
</dict></array>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
xattr -cr "$W/root"
codesign --force --sign - "$APP"
cat > "$W/scripts/postinstall" <<'POST'
#!/bin/sh
# Lance la passerelle dans la session de l'utilisateur connecté.
u=$(stat -f %Su /dev/console)
# Paquet non signé : l'autorisation d'une ancienne version ne vaut plus, on la remet à zéro pour que macOS la redemande.
pkill -f "/Applications/Passerelle NFC TE018.app" || true
[ "$u" = root ] || launchctl asuser "$(id -u "$u")" sudo -u "$u" tccutil reset Accessibility be.te018.passerelle-nfc || true
[ "$u" = root ] || launchctl asuser "$(id -u "$u")" sudo -u "$u" open "/Applications/Passerelle NFC TE018.app" || true
exit 0
POST
chmod +x "$W/scripts/postinstall"
pkgbuild --analyze --root "$W/root" "$W/component.plist" >/dev/null
plutil -replace 0.BundleIsRelocatable -bool NO "$W/component.plist"
pkgbuild --root "$W/root" --component-plist "$W/component.plist" --scripts "$W/scripts" \
  --identifier be.te018.passerelle-nfc --version 1.2 --install-location /Applications "$OUT/passerelle-nfc-macos.pkg" >/dev/null
# Alpine (dépôts en HTTPS, amd64 : le paquet mingw n'existe pas pour arm64).
docker run --rm --platform linux/amd64 -v "$PWD/$SRC:/src:ro" -v "$PWD/$OUT:/out" alpine:3.21 sh -euc '
  apk add --no-cache mingw-w64-gcc >/dev/null
  x86_64-w64-mingw32-gcc -O2 -s -Wall -municode -DUNICODE -D_UNICODE -mwindows -static /src/windows.c -o /out/passerelle-nfc-windows.exe -lwinscard -lwinhttp'
ls -lh "$OUT"

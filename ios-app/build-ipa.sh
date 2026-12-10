#!/bin/bash
# Compila Forma per iPhone senza firma e crea Forma.ipa pronto per Sideloadly / AltStore / SideStore.
# Gira su un Mac (GitHub Actions o Codemagic). Uso: ./build-ipa.sh
set -euo pipefail
cd "$(dirname "$0")"

npm ci
CI=1 npx expo prebuild --platform ios --clean --no-install
cd ios
pod install
xcodebuild \
  -workspace Forma.xcworkspace \
  -scheme Forma \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -archivePath "$PWD/build/Forma.xcarchive" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  archive | tail -40

APP="$PWD/build/Forma.xcarchive/Products/Applications/Forma.app"
OUT="$PWD/../dist"
rm -rf "$OUT" && mkdir -p "$OUT/Payload"
cp -R "$APP" "$OUT/Payload/"

# Firma ad-hoc: serve solo a incorporare il permesso HealthKit nel file.
# Sideloadly/AltStore poi rifirmano con il tuo Apple ID mantenendolo.
if [ -d "$OUT/Payload/Forma.app/Frameworks" ]; then
  find "$OUT/Payload/Forma.app/Frameworks" -maxdepth 1 \( -name "*.framework" -o -name "*.dylib" \) -exec codesign -f -s - {} \;
fi
codesign -f -s - --entitlements Forma/Forma.entitlements "$OUT/Payload/Forma.app"
codesign -d --entitlements - "$OUT/Payload/Forma.app" || true

cd "$OUT" && zip -qry Forma.ipa Payload && rm -rf Payload
echo "Creato: $OUT/Forma.ipa"

#!/bin/sh
# Builds Oboe on a Mac with Xcode.
#   ios/build.sh             build/Oboe.ipa for a phone
#   ios/build.sh simulator   build/simulator/Oboe.app
set -eu
cd "$(dirname "$0")/.."
VERSION="${VERSION:-1.0.0}"

if [ "${1:-}" = simulator ]; then
  SDK=iphonesimulator TARGET=$(uname -m)-apple-ios16.0-simulator APP=build/simulator/Oboe.app
else
  SDK=iphoneos TARGET=arm64-apple-ios16.0 APP=build/Payload/Oboe.app
fi

rm -rf "$APP"
mkdir -p "$APP"
xcrun -sdk "$SDK" swiftc -O -swift-version 5 -parse-as-library -module-name Oboe -target "$TARGET" ios/Oboe.swift -o "$APP/Oboe"
sed "s/@VERSION@/$VERSION/" ios/Info.plist > "$APP/Info.plist"
[ "$SDK" = iphoneos ] || sed -i '' 's/iPhoneOS<\/string>/iPhoneSimulator<\/string>/' "$APP/Info.plist"
plutil -lint "$APP/Info.plist"
cp ios/icons/Icon* "$APP/"
cp -R www "$APP/www"
# A placeholder signature. AltStore replaces it with yours when it installs the app.
codesign --force --sign - "$APP"

if [ "$SDK" = iphoneos ]; then
  rm -f build/Oboe.ipa
  (cd build && zip -qr Oboe.ipa Payload)
  ls -l build/Oboe.ipa
fi

#!/bin/sh
# Opens Oboe on a simulated iPhone and checks that it works. Needs a Mac with Xcode.
set -eu
cd "$(dirname "$0")/.."
sh ios/build.sh simulator

phone=$(xcrun simctl list devices available -j | node -e '
  const all = Object.values(JSON.parse(require("fs").readFileSync(0)).devices).flat();
  console.log(all.find((d) => d.name.startsWith("iPhone")).udid)')
xcrun simctl bootstatus "$phone" -b
xcrun simctl install "$phone" build/simulator/Oboe.app

# Start with a damaged save. The page has to load, ask the phone for the save, find it
# unreadable and ask again before the phone sets a copy aside, so the copy proves that
# the page and the phone can talk to each other.
docs="$(xcrun simctl get_app_container "$phone" app.oboe.study data)/Documents"
mkdir -p "$docs"
echo damaged > "$docs/oboe.json"
xcrun simctl launch "$phone" app.oboe.study
tries=0
until [ -f "$docs/oboe-damaged.json" ]; do
  tries=$((tries + 1))
  if [ $tries -gt 45 ]; then
    xcrun simctl io "$phone" screenshot build/screenshot.png
    echo "error: the page never asked the phone for its save"
    exit 1
  fi
  sleep 2
done
echo "The page and the phone are talking"

# Then a first start, as a new user sees it
xcrun simctl terminate "$phone" app.oboe.study
rm "$docs"/*.json
xcrun simctl launch "$phone" app.oboe.study
sleep 12
xcrun simctl io "$phone" screenshot build/screenshot.png
xcrun simctl spawn "$phone" launchctl list | grep app.oboe.study || { echo "error: the app closed by itself"; exit 1; }

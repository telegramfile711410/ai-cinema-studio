#!/usr/bin/env bash
# Launch Chrome with Remote Debugging (CDP) and persistent profile for Google Flow AI
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROFILE_DIR="${SCRIPT_DIR}/flow-profile"
mkdir -p "$PROFILE_DIR"

echo "Launching Chrome with CDP on port 9222..."
echo "Profile: $PROFILE_DIR"

if [[ "$OSTYPE" == "darwin"* ]]; then
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    --remote-debugging-port=9222 \
    --user-data-dir="$PROFILE_DIR" \
    "https://labs.google/fx/tools/flow" &
else
  google-chrome \
    --remote-debugging-port=9222 \
    --user-data-dir="$PROFILE_DIR" \
    "https://labs.google/fx/tools/flow" &
fi

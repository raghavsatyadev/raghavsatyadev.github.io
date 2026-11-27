#!/usr/bin/env bash
# Rebuild ../card-light.png and ../card-dark.png from card.html (needs Chrome).
set -e
cd "$(dirname "$0")"
chrome="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
dir="$(pwd -W 2>/dev/null || pwd)"
for theme in light dark; do
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=840,336 --default-background-color=00000000 --virtual-time-budget=10000 \
    --screenshot="$dir/../card-$theme.png" "file:///${dir#/}/card.html#$theme"
done

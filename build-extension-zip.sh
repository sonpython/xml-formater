#!/usr/bin/env bash
# Builds the Chrome Web Store zip from an explicit allowlist of runtime files.
# Never zips the repo root blindly, so fixtures, plans, and store assets can
# never leak into the published package.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
OUT_DIR="dist"
OUT="$OUT_DIR/xml-formatter-$VERSION.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT"

zip -q "$OUT" \
  manifest.json \
  background.js \
  formatter/xml-tree-renderer.js \
  formatter/xml-search.js \
  formatter/xml-toolbar.js \
  formatter/xml-formatter-content.js \
  formatter/xml-viewer.css \
  icons/icon-16.png \
  icons/icon-32.png \
  icons/icon-48.png \
  icons/icon-128.png

echo "built $OUT"
unzip -l "$OUT"

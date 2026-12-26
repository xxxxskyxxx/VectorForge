#!/bin/bash
# VectorForge installer for macOS: copies the panel and allows unsigned CEP panels for this user.
cd "$(dirname "$0")" || exit 1
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/com.vectorforge.panel"
mkdir -p "$HOME/Library/Application Support/Adobe/CEP/extensions"
rm -rf "$DEST"
cp -R "com.vectorforge.panel" "$DEST" || { echo "Copy failed."; exit 1; }
for v in 9 10 11 12 13; do defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1; done
echo "Installed to: $DEST"
echo "Restart Illustrator, then open Window > Extensions > VectorForge."

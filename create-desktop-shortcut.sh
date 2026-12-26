#!/usr/bin/env bash
set -e
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
DESKTOP_DIR="${HOME}/Desktop"
mkdir -p "$DESKTOP_DIR"

if [[ "$(uname)" == "Darwin" ]]; then
  SHORTCUT="${DESKTOP_DIR}/Kathi AI.command"
  cat > "$SHORTCUT" <<EOF
#!/usr/bin/env bash
cd "$REPO_DIR"
./start-kathi-ai.sh
EOF
  chmod +x "$SHORTCUT"
  echo "Created macOS Desktop shortcut: $SHORTCUT"
else
  SHORTCUT="${DESKTOP_DIR}/Kathi-AI.desktop"
  cat > "$SHORTCUT" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Kathi AI
Comment=Launch Kathi AI v3.0 Cloud Intelligence Studio
Exec=${REPO_DIR}/start-kathi-ai.sh
Icon=${REPO_DIR}/web-app/public/kathi-ai.png
Terminal=true
Categories=Development;Utility;
EOF
  chmod +x "$SHORTCUT"
  echo "Created Linux Desktop shortcut: $SHORTCUT"
fi

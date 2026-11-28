#!/bin/bash
# ダブルクリックでBPMナビを起動し、ブラウザで開きます
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。https://nodejs.org からLTS版をインストールしてください。"
  read -r -p "Enterキーで閉じます"
  exit 1
fi
(sleep 1; open "http://localhost:${PORT:-3000}") &
node server.js

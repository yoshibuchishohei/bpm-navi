#!/bin/bash
# ダブルクリックでBPMナビを起動し、ブラウザで開きます
# 初回や更新後は、必要なものを自動でインストール・ビルドします
cd "$(dirname "$0")" || exit 1

fail() { echo; echo "$1"; read -r -p "Enterキーで閉じます"; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js が見つかりません。https://nodejs.org からLTS版（20.19以上）をインストールしてください。"

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  echo "必要なものをインストールしています（初回は1分ほどかかります）…"
  npm install || fail "インストールに失敗しました。上のメッセージを確認してください。"
  touch node_modules
fi

if [ ! -f web/dist/index.html ] || [ -n "$(find web/src web/index.html -newer web/dist/index.html 2>/dev/null | head -1)" ]; then
  echo "画面をビルドしています…"
  npm run build || fail "ビルドに失敗しました。上のメッセージを確認してください。"
fi

(sleep 1; open "http://localhost:${PORT:-3000}") &
node server.js

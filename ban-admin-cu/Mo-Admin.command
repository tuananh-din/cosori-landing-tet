#!/bin/bash
# Bấm đúp để mở trang admin
cd "$(dirname "$0")" || exit 1
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null; then echo "Máy chưa có Node.js. Cài tại https://nodejs.org rồi mở lại file này."; read -r; exit 1; fi
(sleep 2; open "http://localhost:4321/admin") &
node server.js || read -r -p "Nhấn Enter để đóng."

#!/bin/sh
# Double-click to start the coach and open it in your browser.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js first: https://nodejs.org"; read -r _; exit 1; }
[ -d node_modules/three ] || npm install || exit 1
(sleep 1; open http://localhost:3000) &
exec npm start

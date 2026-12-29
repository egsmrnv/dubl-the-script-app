#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null; then
  echo "Для запуска нужен Node.js 24 с npm."
  exit 1
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
npm run dev -- --open

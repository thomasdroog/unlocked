#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is niet geinstalleerd. Download de LTS-versie op https://nodejs.org en probeer opnieuw."
  open https://nodejs.org; read -p "Druk op Enter om te sluiten"; exit 1
fi
(sleep 1; open http://localhost:3000) &
node server.js

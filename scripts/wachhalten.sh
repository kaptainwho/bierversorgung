#!/usr/bin/env bash
# Liest Adresse und öffentlichen Schlüssel aus config.js und fragt die Datenbank ab.
# Schlägt fehl, wenn die Datenbank nicht antwortet; GitHub zeigt den Lauf dann rot an.
set -euo pipefail
cd "$(dirname "$0")/.."

url=$(sed -n 's/^ *url: *"\([^"]*\)".*/\1/p' config.js)
key=$(sed -n 's/^ *key: *"\([^"]*\)".*/\1/p' config.js)
[ -n "$url" ] && [ -n "$key" ] || { echo "url oder key fehlt in config.js"; exit 1; }

for tabelle in restaurants ratings; do
  antwort=$(curl --fail --silent --show-error --max-time 30 --retry 3 --retry-delay 10 \
    -H "apikey: $key" "$url/rest/v1/$tabelle?select=id&limit=1")
  case "$antwort" in
    \[*) echo "$tabelle: Datenbank antwortet" ;;
    *) echo "$tabelle: unerwartete Antwort"; exit 1 ;;
  esac
done

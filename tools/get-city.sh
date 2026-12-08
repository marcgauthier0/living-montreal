#!/bin/sh
# La géométrie est versionnée dans le fork.
set -eu
cd "$(dirname "$0")/.."
test -s cities/montreal/static/ville-marie.json || { echo "Exécutez npm run bake pour générer la géométrie."; exit 1; }
echo "La maquette de Ville-Marie est prête."

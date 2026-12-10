#!/usr/bin/env bash
# check-openapi.sh — vérifie que le contrat OpenAPI couvre TOUTES
# les routes API enregistrées (et inversement).
#
# Usage (depuis la racine du dépôt, pile démarrée) :
#   ./scripts/check-openapi.sh
# Code de sortie : 0 si aucun écart, 1 sinon.
#
# Méthode : `php artisan route:list` dans le conteneur `api` (via
# l'overlay de dev) comparé aux chemins/méthodes de
# docs/api/openapi.yaml. Les paramètres de route ({id}, {offerId})
# sont normalisés en {} pour la comparaison.

set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SPEC="$ROOT/docs/api/openapi.yaml"
COMPOSE_DEV=(-f "$ROOT/docker-compose.yml" -f "$ROOT/docker-compose.dev.yml")

norm_line() { # lit stdin «METHOD /api/v1/path/{p}» -> «METHOD /path/{}»
    sed -E 's#\{[^}]+\}#{}#g; s# api/v1/# /#'
}

# --- Routes réelles -------------------------------------------------------
ROUTES="$(docker compose "${COMPOSE_DEV[@]}" run --rm --no-deps api \
    php artisan route:list --path=api/v1 --json 2>/dev/null \
    | awk '/^\[\{/{f=1} f' \
    | python -c "
import sys, json
for r in json.load(sys.stdin):
    for m in r['method'].split('|'):
        if m != 'HEAD':
            print(m.upper() + ' /' + r['uri'].removeprefix('api/v1/'))
" | sort -u | norm_line)"

# --- Contrat OpenAPI ------------------------------------------------------
SPEC_ROUTES="$(python - "$SPEC" <<'PY' | sort -u | norm_line
import re, sys
text = open(sys.argv[1], encoding='utf-8').read()
paths_block = text.split('paths:', 1)[1].split('\ncomponents:', 1)[0]
current = None
for line in paths_block.splitlines():
    m = re.match(r'^  (/\S+):\s*$', line)
    if m:
        current = m.group(1)
        continue
    m = re.match(r'^    (get|post|put|patch|delete|head|options|trace):\s*$', line)
    if m and current:
        print(m.group(1).upper() + ' ' + current)
PY
)"

MISSING="$(comm -23 <(echo "$ROUTES") <(echo "$SPEC_ROUTES"))"
EXTRA="$(comm -13 <(echo "$ROUTES") <(echo "$SPEC_ROUTES"))"

if [ -n "$MISSING" ] || [ -n "$EXTRA" ]; then
    [ -n "$MISSING" ] && { echo "ÉCARTS — routes API absentes du contrat :"; echo "$MISSING"; }
    [ -n "$EXTRA" ] && { echo "ÉCARTS — routes du contrat absentes de l'API :"; echo "$EXTRA"; }
    exit 1
fi

echo "OK : $(echo "$ROUTES" | wc -l) routes API = contrat OpenAPI ($(echo "$SPEC_ROUTES" | wc -l) opérations)."

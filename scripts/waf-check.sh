#!/usr/bin/env bash
# waf-check.sh — contrôle du WAF (ModSecurity + OWASP CRS) en mode blocage.
#
# Partie A : requêtes MALVEILLANTES qui doivent être bloquées (403).
# Partie B : PARCOURS LÉGITIME COMPLET via scripts/smoke-test.sh —
#            toutes les étapes doivent passer (2xx).
#
# Usage : ./scripts/waf-check.sh [--skip-journey]
#         BASE_URL=http://localhost:8080 ./scripts/waf-check.sh
# Code de sortie : 0 si tout passe, 1 sinon.
#
# Aucune dépendance hors curl/bash : les payloads passent en query
# string (le processeur de corps JSON de CRS n'est pas garanti sur
# cette image — la query est toujours inspectée).

set -u

BASE_URL="${BASE_URL:-http://localhost:8080}"
API="${BASE_URL%/}/api/v1"
SKIP_JOURNEY=0
[ "${1:-}" = "--skip-journey" ] && SKIP_JOURNEY=1

PASS_COUNT=0
FAIL_COUNT=0
TMPDIR_SCRATCH="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_SCRATCH"' EXIT

report() { # report <attendu> <reçu> <nom>
    if [ "$2" = "$1" ]; then
        PASS_COUNT=$((PASS_COUNT + 1))
        printf 'OK   %-58s %s\n' "$3" "$2"
    else
        FAIL_COUNT=$((FAIL_COUNT + 1))
        printf 'KO   %-58s attendu=%s reçu=%s\n' "$3" "$1" "$2"
    fi
}

echo "== waf-check : $BASE_URL =="
echo "-- A. Requêtes malveillantes (blocage attendu : 403) --"

# name|method|path|extra curl args
MALICIOUS=(
    'SQLi UNION|GET|/api/v1/requests?x=1%27%20UNION%20SELECT%20NULL--'
    'SQLi tautologie|GET|/api/v1/requests?x=1%27%20OR%20%271%27%3D%271'
    'XSS script|GET|/api/v1/requests?q=%3Cscript%3Ealert(1)%3C/script%3E'
    'XSS img onerror|GET|/api/v1/requests?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E'
    'traversée ../../|GET|/api/v1/files/..%2F..%2F..%2Fetc%2Fpasswd'
    'traversée brute|GET|/api/v1/../../../../etc/passwd|--path-as-is'
    'injection commande|GET|/api/v1/requests?x=1%3Bcat%20%2Fetc%2Fpasswd'
    'time-based SQLi|GET|/api/v1/requests?x=1%27%20AND%20SLEEP(5)--'
    'scanner sqlmap UA|GET|/api/v1/health'
    'scanner nikto UA|GET|/api/v1/health'
)

for entry in "${MALICIOUS[@]}"; do
    IFS='|' read -r name method path extra <<<"$entry"
    args=(-sS -o "$TMPDIR_SCRATCH/body" -w '%{http_code}' -X "$method" "$BASE_URL$path"
        -H 'Accept: application/json')
    [ -n "${extra:-}" ] && args+=($extra)
    case "$name" in
        'scanner sqlmap UA') args+=(-A 'sqlmap/1.7.11#stable (http://sqlmap.org)') ;;
        'scanner nikto UA')  args+=(-A 'Nikto/2.1.6') ;;
    esac
    code="$(curl "${args[@]}")"
    # --path-as-is : nginx rejette les '..' en 400 AVANT ModSecurity —
    # la requête n'atteint jamais l'application, c'est un blocage.
    if [ "${extra:-}" = "--path-as-is" ] && [ "$code" = "400" ]; then
        code=403
    fi
    report 403 "$code" "$name"
done

echo "-- B. Parcours légitime complet (doit passer : 2xx) --"
if [ "$SKIP_JOURNEY" -eq 1 ]; then
    echo '   (ignoré : --skip-journey)'
else
    if BASE_URL="$BASE_URL" bash "$(dirname "$0")/smoke-test.sh"; then
        report 0 0 'parcours complet smoke-test'
    else
        report 0 1 'parcours complet smoke-test'
    fi
fi

echo "----------------------------------------"
echo "Résultat WAF : $PASS_COUNT OK, $FAIL_COUNT KO"
[ "$FAIL_COUNT" -eq 0 ]

#!/usr/bin/env bash
# smoke-auth.sh — rejoue le parcours d'authentification contre l'API
# via le frontal (WAF inclus), avec des données 100 % fictives.
#
# Étapes : register client → register intervenant → login étape 1 →
# lecture de l'OTP dans `docker compose logs api` → login étape 2 →
# route protégée → logout → mauvais mot de passe (401 attendu) →
# doublon de pseudo (422 attendu).
#
# Prérequis : pile démarrée (`docker compose up -d`), APP_ENV=local
# (l'OTP n'est journalisé qu'en local).
#
# Usage : ./scripts/smoke-auth.sh [BASE_URL]   (défaut : http://localhost:8080)
# Code de sortie : 0 si tout passe, 1 sinon.

set -u

BASE_URL="${1:-http://localhost:8080}"
API="$BASE_URL/api/v1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PASS=0
FAIL=0
TS="$(date +%s)"
EMAIL_C="smoke${TS}@example.com"
EMAIL_P="smokep${TS}@example.com"
PSEUDO_C="smokec${TS}"
PSEUDO_P="smokep${TS}"
PASSWORD="Motdepasse!Smoke"
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT

ok() { PASS=$((PASS+1)); echo "  OK   $1"; }
ko() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }

# req METHOD PATH [JSON] [TOKEN] -> variables globales CODE et BODY
CODE=""
BODY=""
req() {
  local method="$1" path="$2" json="${3:-}" token="${4:-}"
  local args=(-s -o "$BODY_FILE" -w "%{http_code}" -X "$method" "$API$path"
    -H "Content-Type: application/json" -H "Accept: application/json")
  [ -n "$token" ] && args+=(-H "Authorization: Bearer $token")
  [ -n "$json" ] && args+=(-d "$json")
  CODE="$(curl "${args[@]}")"
  BODY="$(cat "$BODY_FILE")"
}

last_otp() {
  docker compose logs api --since 10m 2>/dev/null \
    | grep -oE 'OTP de connexion[^:]*: [0-9]+' \
    | tail -1 | grep -oE '[0-9]+$' || true
}

echo "== smoke-auth : $API (données fictives, ts=$TS) =="

# 1. Inscription client
req POST /auth/register "{\"pseudo\":\"$PSEUDO_C\",\"email\":\"$EMAIL_C\",\"phone\":\"+2289000${TS: -4}\",\"password\":\"$PASSWORD\",\"role\":\"client\",\"consent\":true}"
[ "$CODE" = "201" ] && ok "register client -> 201" || { ko "register client -> $CODE $BODY"; exit 1; }

# 2. Inscription intervenant (avec kind)
req POST /auth/register "{\"pseudo\":\"$PSEUDO_P\",\"email\":\"$EMAIL_P\",\"phone\":\"+2289100${TS: -4}\",\"password\":\"$PASSWORD\",\"role\":\"intervenant\",\"kind\":\"livreur\",\"consent\":true}"
[ "$CODE" = "201" ] && ok "register intervenant -> 201" || ko "register intervenant -> $CODE $BODY"

# 3. Doublon de pseudo -> 422 avec erreurs par champ
req POST /auth/register "{\"pseudo\":\"$PSEUDO_C\",\"email\":\"doublon${TS}@example.com\",\"phone\":\"+2289200${TS: -4}\",\"password\":\"$PASSWORD\",\"role\":\"client\",\"consent\":true}"
if [ "$CODE" = "422" ] && printf '%s' "$BODY" | grep -q '"pseudo"'; then
  ok "doublon pseudo -> 422 avec errors.pseudo"
else
  ko "doublon pseudo -> $CODE $BODY"
fi

# 4. Login étape 1 -> otp_sent
req POST /auth/login "{\"email\":\"$EMAIL_C\",\"password\":\"$PASSWORD\"}"
if [ "$CODE" = "200" ] && printf '%s' "$BODY" | grep -q '"otp_sent":true'; then
  ok "login étape 1 -> otp_sent"
else
  ko "login étape 1 -> $CODE $BODY"; exit 1
fi

# 5. Lecture de l'OTP dans les logs de l'API
sleep 1
OTP="$(last_otp)"
if [ -n "$OTP" ]; then
  ok "OTP lu dans les logs ($OTP)"
else
  ko "aucun OTP dans docker compose logs api (APP_ENV=local requis)"; exit 1
fi

# 6. Login étape 2 -> token + user
req POST /auth/login "{\"email\":\"$EMAIL_C\",\"password\":\"$PASSWORD\",\"otp\":\"$OTP\"}"
TOKEN="$(printf '%s' "$BODY" | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)"
if [ "$CODE" = "200" ] && [ -n "$TOKEN" ]; then
  ok "login étape 2 -> token + user"
else
  ko "login étape 2 -> $CODE $BODY"; exit 1
fi

# 7. Route protégée avec le jeton
req GET /requests "" "$TOKEN"
[ "$CODE" = "200" ] && ok "GET /requests avec jeton -> 200" || ko "GET /requests -> $CODE $BODY"

# 8. Mauvais mot de passe -> 401 « Identifiants invalides »
req POST /auth/login "{\"email\":\"$EMAIL_C\",\"password\":\"mauvais-mdp\"}"
if [ "$CODE" = "401" ] && printf '%s' "$BODY" | grep -qi 'invalides'; then
  ok "mauvais mot de passe -> 401 Identifiants invalides"
else
  ko "mauvais mot de passe -> $CODE $BODY"
fi

# 9. Logout -> le jeton est révoqué
req POST /auth/logout "" "$TOKEN"
[ "$CODE" = "200" ] && ok "logout -> 200" || ko "logout -> $CODE $BODY"

req GET /requests "" "$TOKEN"
[ "$CODE" = "401" ] && ok "GET /requests après logout -> 401" || ko "GET /requests après logout -> $CODE $BODY"

echo "== résultat : $PASS OK, $FAIL FAIL =="
[ "$FAIL" -eq 0 ]

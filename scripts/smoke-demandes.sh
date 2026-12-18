#!/usr/bin/env bash
# smoke-demandes.sh — scénario F1b complet contre l'API via le WAF :
# connexion des comptes de démonstration → publication d'une demande
# de chaque type → liste des demandes ouvertes (intervenant validé) →
# dépôt d'offre → acceptation → mission créée → annulation → 403
# pour l'intervenant non validé.
#
# Prérequis : pile démarrée, comptes démo seedés (AUTO_SEED_DEMO),
# APP_ENV=local (l'OTP n'est journalisé qu'en local).
#
# Usage : ./scripts/smoke-demandes.sh [BASE_URL]   (défaut : http://localhost:8080)
# Code de sortie : 0 si tout passe, 1 sinon.

set -u

BASE_URL="${1:-http://localhost:8080}"
API="$BASE_URL/api/v1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PASS=0
FAIL=0
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT

ok() { PASS=$((PASS+1)); echo "  OK   $1"; }
ko() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }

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

json_field() { printf '%s' "$BODY" | grep -oE "\"$1\":\"[^\"]+\"" | head -1 | cut -d'"' -f4; }

last_otp() {
  docker compose logs api --since 10m 2>/dev/null \
    | grep -oE 'OTP de connexion[^:]*: [0-9]+' \
    | tail -1 | grep -oE '[0-9]+$' || true
}

login() { # $1=email -> token dans TOKEN_OUT
  local email="$1" pass="${2:-RelaisDemo!2026}"
  req POST /auth/login "{\"email\":\"$email\",\"password\":\"$pass\"}"
  [ "$CODE" = "200" ] || { echo "login étape 1 $email -> $CODE $BODY" >&2; return 1; }
  sleep 1
  local otp; otp="$(last_otp)"
  [ -n "$otp" ] || { echo "aucun OTP dans les logs pour $email" >&2; return 1; }
  req POST /auth/login "{\"email\":\"$email\",\"password\":\"$pass\",\"otp\":\"$otp\"}"
  [ "$CODE" = "200" ] || { echo "login étape 2 $email -> $CODE $BODY" >&2; return 1; }
  TOKEN_OUT="$(json_field token)"
  [ -n "$TOKEN_OUT" ]
}

echo "== smoke-demandes : $API =="

# --- Connexions -------------------------------------------------------------
TOKEN_OUT=""
login "client@demo.relais"    && ok "login client"    || { ko "login client"; exit 1; }
CLIENT_TOKEN="$TOKEN_OUT"
login "livreur@demo.relais"   && ok "login intervenant validé" || { ko "login livreur"; exit 1; }
PROVIDER_TOKEN="$TOKEN_OUT"
login "prestataire@demo.relais" && ok "login intervenant en attente" || { ko "login prestataire"; exit 1; }
PENDING_TOKEN="$TOKEN_OUT"

# --- 403 : l'intervenant non validé ne voit pas les demandes ----------------
req GET /requests "" "$PENDING_TOKEN"
[ "$CODE" = "403" ] && ok "GET /requests (non validé) -> 403" || ko "GET /requests non validé -> $CODE $BODY"

# --- Publication : une demande par type ------------------------------------
TS="$(date +%s)"
declare -A REQ_IDS

publish() { # $1=type $2=json -> id dans REQ_ID
  req POST /requests "$2" "$CLIENT_TOKEN"
  if [ "$CODE" = "201" ]; then
    REQ_ID="$(json_field id)"
    REQ_IDS[$1]="$REQ_ID"
    ok "POST /requests type=$1 -> 201 ($REQ_ID)"
  else
    ko "POST /requests type=$1 -> $CODE $BODY"
  fi
}

BASE="\"title\":\"Smoke $TS\",\"description\":\"Demande fictive de test\",\"location_public\":\"Cotonou\""

publish course "{\"type\":\"course\",$BASE,\"budget_max_xof\":30000,\"details\":{\"pickup_place\":\"Marche\",\"delivery_place\":\"Domicile\"},\"items\":[{\"label\":\"Riz\",\"quantity\":1}]}"
publish service "{\"type\":\"service\",$BASE,\"details\":{\"category\":\"menage\"}}"
publish maison "{\"type\":\"maison\",$BASE,\"address_private\":\"Villa test rue 1\",\"details\":{\"period_start\":\"2027-03-01T08:00:00Z\",\"period_end\":\"2027-03-08T18:00:00Z\",\"checks\":[\"poubelles\"]}}"
publish construction "{\"type\":\"construction\",$BASE,\"details\":{\"work_type\":\"renovation\",\"quote_required\":true,\"milestones\":[{\"label\":\"Fondations\",\"amount_xof\":500000}]}}"

# --- Liste des demandes ouvertes (intervenant validé) -----------------------
req GET "/requests?status=publiee" "" "$PROVIDER_TOKEN"
if [ "$CODE" = "200" ] && printf '%s' "$BODY" | grep -q '"publiee"'; then
  ok "GET /requests?status=publiee (intervenant) -> 200"
else
  ko "GET /requests intervenant -> $CODE $BODY"
fi

# --- Offre + acceptation sur la demande course ------------------------------
RID="${REQ_IDS[course]:-}"
if [ -z "$RID" ]; then
  ko "pas de demande course à exploiter"
else
  req POST "/requests/$RID/offers" '{"price_xof":25000,"delay_hours":24,"message":"Je m en occupe."}' "$PROVIDER_TOKEN"
  [ "$CODE" = "201" ] && ok "POST offre -> 201" || ko "POST offre -> $CODE $BODY"

  OID="$(json_field id)"

  # Le client voit l'offre
  req GET "/requests/$RID/offers" "" "$CLIENT_TOKEN"
  if [ "$CODE" = "200" ] && printf '%s' "$BODY" | grep -q "$OID"; then
    ok "GET offres (client) contient l'offre"
  else
    ko "GET offres client -> $CODE $BODY"
  fi

  # Le client accepte -> mission créée
  req POST "/requests/$RID/offers/$OID/accept" "" "$CLIENT_TOKEN"
  MID="$(json_field id)"
  if [ "$CODE" = "201" ] && [ -n "$MID" ]; then
    ok "accept offre -> 201, mission $MID"
    req GET "/missions/$MID" "" "$CLIENT_TOKEN"
    [ "$CODE" = "200" ] && ok "GET /missions/$MID -> 200" || ko "GET mission -> $CODE $BODY"
  else
    ko "accept offre -> $CODE $BODY"
  fi
fi

# --- Annulation d'une demande publiée ---------------------------------------
SID="${REQ_IDS[service]:-}"
if [ -n "$SID" ]; then
  req POST "/requests/$SID/cancel" "" "$CLIENT_TOKEN"
  [ "$CODE" = "200" ] && ok "cancel demande -> 200" || ko "cancel -> $CODE $BODY"
  req POST "/requests/$SID/cancel" "" "$CLIENT_TOKEN"
  [ "$CODE" = "409" ] && ok "re-cancel -> 409" || ko "re-cancel -> $CODE $BODY (attendu 409)"
fi

echo "== résultat : $PASS OK, $FAIL FAIL =="
[ "$FAIL" -eq 0 ]

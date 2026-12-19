#!/usr/bin/env bash
# smoke-missions.sh — scénario F2 complet contre l'API via le WAF :
# mission acceptée → étapes (en_cours, preuve_deposee avec image,
# en_route) → code de remise (client génère, intervenant valide) →
# paiement idempotent → séquestre (webhook PSP) → OTP client →
# versement → OTP intervenant → clôture → reçu → chat → auth canal.
#
# Prérequis : pile démarrée, comptes démo seedés (AUTO_SEED_DEMO),
# APP_ENV=local (les OTP ne sont journalisés qu'en local),
# psp-simulator actif (webhooks funds_received / payout_sent).
#
# Usage : ./scripts/smoke-missions.sh [BASE_URL]   (défaut : http://localhost:8080)
# Code de sortie : 0 si tout passe, 1 sinon.

set -u

BASE_URL="${1:-http://localhost:8080}"
API="$BASE_URL/api/v1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PASS=0
FAIL=0
BODY_FILE="$(mktemp)"
# curl.exe (Windows) ne résout pas les chemins /tmp de Git Bash :
# la preuve est écrite dans le dépôt et supprimée au nettoyage.
PROOF_PNG=".smoke-proof.png"
trap 'rm -f "$BODY_FILE" "$PROOF_PNG"' EXIT
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' \
  | base64 -d > "$PROOF_PNG"

ok() { PASS=$((PASS+1)); echo "  OK   $1"; }
ko() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }

CODE=""
BODY=""
req() {
  local method="$1" path="$2" json="${3:-}" token="${4:-}" idem="${5:-}"
  local args=(-s -o "$BODY_FILE" -w "%{http_code}" -X "$method" "$API$path"
    -H "Content-Type: application/json" -H "Accept: application/json")
  [ -n "$token" ] && args+=(-H "Authorization: Bearer $token")
  [ -n "$idem" ]  && args+=(-H "Idempotency-Key: $idem")
  [ -n "$json" ] && args+=(-d "$json")
  CODE="$(curl "${args[@]}")"
  BODY="$(cat "$BODY_FILE")"
}

req_form() { # POST multipart : $1=path $2=token
  CODE="$(curl -s -o "$BODY_FILE" -w "%{http_code}" -X POST "$API$1" \
    -H "Accept: application/json" -H "Authorization: Bearer $2" \
    -F "status=$STEP_STATUS" -F "note=Etape de test smoke" \
    -F "proofs[]=@$PROOF_PNG;type=image/png")"
  BODY="$(cat "$BODY_FILE")"
}

json_field() { printf '%s' "$BODY" | grep -oE "\"$1\":\"[^\"]+\"" | head -1 | cut -d'"' -f4; }
json_num()   { printf '%s' "$BODY" | grep -oE "\"$1\":[0-9]+" | head -1 | cut -d: -f2; }

last_otp() { # $1 = motif ("connexion" ou "paiement")
  docker compose logs api --since 10m 2>/dev/null \
    | grep -oE "OTP[^:]*: [0-9]+" | tail -1 | grep -oE '[0-9]+$' || true
}
last_payment_otp() {
  docker compose logs api --since 10m 2>/dev/null \
    | grep -oE 'OTP paiement[^:]*: [0-9]+' | tail -1 | grep -oE '[0-9]+$' || true
}

login() { # $1=email -> token dans TOKEN_OUT
  local email="$1" pass="${2:-RelaisDemo!2026}"
  req POST /auth/login "{\"email\":\"$email\",\"password\":\"$pass\"}"
  [ "$CODE" = "200" ] || { echo "login étape 1 $email -> $CODE $BODY" >&2; return 1; }
  sleep 1
  local otp; otp="$(last_otp connexion)"
  [ -n "$otp" ] || { echo "aucun OTP dans les logs pour $email" >&2; return 1; }
  req POST /auth/login "{\"email\":\"$email\",\"password\":\"$pass\",\"otp\":\"$otp\"}"
  [ "$CODE" = "200" ] || { echo "login étape 2 $email -> $CODE $BODY" >&2; return 1; }
  TOKEN_OUT="$(json_field token)"
  [ -n "$TOKEN_OUT" ]
}

echo "== smoke-missions : $API =="

# --- Connexions -------------------------------------------------------------
TOKEN_OUT=""
login "client@demo.relais"  && ok "login client"   || { ko "login client"; exit 1; }
CLIENT_TOKEN="$TOKEN_OUT"
login "livreur@demo.relais" && ok "login livreur"  || { ko "login livreur"; exit 1; }
PROVIDER_TOKEN="$TOKEN_OUT"

# --- Mission : demande → offre → acceptation --------------------------------
TS="$(date +%s)"
req POST /requests "{\"type\":\"course\",\"title\":\"Smoke mission $TS\",\"description\":\"Test F2\",\"location_public\":\"Cotonou\",\"budget_max_xof\":30000,\"details\":{\"pickup_place\":\"Marche\",\"delivery_place\":\"Domicile\"},\"items\":[{\"label\":\"Riz\",\"quantity\":1}]}" "$CLIENT_TOKEN"
[ "$CODE" = "201" ] && ok "POST /requests -> 201" || { ko "POST /requests -> $CODE $BODY"; exit 1; }
RID="$(json_field id)"

req POST "/requests/$RID/offers" '{"price_xof":25000,"delay_hours":24,"message":"Je m en occupe."}' "$PROVIDER_TOKEN"
[ "$CODE" = "201" ] && ok "POST offre -> 201" || { ko "POST offre -> $CODE $BODY"; exit 1; }
OID="$(json_field id)"

req POST "/requests/$RID/offers/$OID/accept" "" "$CLIENT_TOKEN"
MID="$(json_field id)"
if [ "$CODE" = "201" ] && [ -n "$MID" ]; then
  ok "accept -> 201, mission $MID"
else
  ko "accept -> $CODE $BODY"; exit 1
fi

# --- Étapes de mission (intervenant, multipart) ------------------------------
step() { # $1=status cible
  STEP_STATUS="$1"
  req_form "/missions/$MID/steps" "$PROVIDER_TOKEN"
  if [ "$CODE" = "201" ]; then ok "POST steps status=$1 -> 201"
  else ko "POST steps status=$1 -> $CODE $BODY"; fi
}

step en_cours
step preuve_deposee   # exige ≥1 preuve : l'image PNG jointe
step en_route

# --- Code de remise : client génère, intervenant valide ----------------------
req POST "/missions/$MID/delivery-code" "" "$CLIENT_TOKEN"
DC="$(json_field delivery_code)"
if [ "$CODE" = "200" ] && [ -n "$DC" ]; then
  ok "POST delivery-code (client) -> 200, code à 6 chiffres"
else
  ko "POST delivery-code -> $CODE $BODY"; exit 1
fi

# Le client ne peut pas se régénérer le code hors en_route ? (déjà ok)
# L'intervenant valide le code.
req POST "/missions/$MID/delivery-code/validate" "{\"code\":\"$DC\"}" "$PROVIDER_TOKEN"
if [ "$CODE" = "200" ]; then ok "validate code -> 200 (mission livree)"
else ko "validate code -> $CODE $BODY"; fi

# Code déjà consommé : second essai -> 422/409
req POST "/missions/$MID/delivery-code/validate" "{\"code\":\"$DC\"}" "$PROVIDER_TOKEN"
[ "$CODE" = "422" ] || [ "$CODE" = "409" ] && ok "re-validate -> $CODE (code consommé)" || ko "re-validate -> $CODE $BODY"

# --- Chat + canal privé -------------------------------------------------------
req GET "/missions/$MID/messages" "" "$CLIENT_TOKEN"
[ "$CODE" = "200" ] && ok "GET messages -> 200" || ko "GET messages -> $CODE $BODY"
# Politique anti-contournement : obligatoire avant le 1er message (428
# sinon). Si le compte l'a déjà acceptée, le POST passe directement.
req POST "/missions/$MID/messages" '{"body":"Message de test smoke."}' "$CLIENT_TOKEN"
if [ "$CODE" = "428" ]; then
  ok "POST message sans politique -> 428 (attendu)"
  req POST /me/chat-policy/accept "" "$CLIENT_TOKEN"
  [ "$CODE" = "200" ] && ok "POST chat-policy/accept -> 200" || ko "chat-policy/accept -> $CODE $BODY"
  req POST "/missions/$MID/messages" '{"body":"Message de test smoke."}' "$CLIENT_TOKEN"
  [ "$CODE" = "201" ] && ok "POST message après politique -> 201" || ko "POST message -> $CODE $BODY"
elif [ "$CODE" = "201" ]; then
  ok "POST message (politique déjà acceptée) -> 201"
else
  ko "POST message -> $CODE $BODY"
fi

# Authentification du canal privé Reverb (participants uniquement)
# --- Paiement : initiation idempotente ---------------------------------------
IDEM="smoke-$TS-$RANDOM"
req POST /payments "{\"mission_id\":\"$MID\"}" "$CLIENT_TOKEN" "$IDEM"
[ "$CODE" = "201" ] && ok "POST /payments -> 201" || { ko "POST /payments -> $CODE $BODY"; exit 1; }
PAY="$(json_field id)"
[ -n "$PAY" ] || PAY="$(printf '%s' "$BODY" | grep -oE '"id":"[^"]+"' | head -1 | cut -d'"' -f4)"

# Rejeu idempotent : même clé → même paiement, pas de doublon
req POST /payments "{\"mission_id\":\"$MID\"}" "$CLIENT_TOKEN" "$IDEM"
[ "$CODE" = "200" ] && ok "rejeu idempotent -> 200 (même paiement)" || ko "rejeu -> $CODE $BODY"

# Attente des fonds : le psp-simulator envoie funds_received → sequestre
for i in $(seq 1 15); do
  req GET "/payments/$PAY" "" "$CLIENT_TOKEN"
  PST="$(printf '%s' "$BODY" | grep -oE '"status":"[^"]+"' | head -1 | cut -d'"' -f4)"
  [ "$PST" = "sequestre" ] && break
  sleep 2
done
[ "$PST" = "sequestre" ] && ok "paiement sequestre (webhook PSP)" || ko "paiement statut=$PST au lieu de sequestre"

# --- OTP client : confirme la remise → versement envoyé ----------------------
req POST "/payments/$PAY/otp" "" "$CLIENT_TOKEN"
[ "$CODE" = "202" ] && ok "POST otp client -> 202" || ko "POST otp client -> $CODE $BODY"
sleep 1
OTP_C="$(last_payment_otp)"
if [ -n "$OTP_C" ]; then
  req POST "/payments/$PAY/confirm" "{\"otp\":\"$OTP_C\"}" "$CLIENT_TOKEN"
  [ "$CODE" = "200" ] && ok "confirm client -> 200 (versement_envoye)" || ko "confirm client -> $CODE $BODY"
else
  ko "OTP paiement client introuvable dans les logs"
fi

# --- OTP intervenant : confirme la réception → clôture -----------------------
for i in $(seq 1 15); do
  req GET "/payments/$PAY" "" "$PROVIDER_TOKEN"
  PST="$(printf '%s' "$BODY" | grep -oE '"status":"[^"]+"' | head -1 | cut -d'"' -f4)"
  [ "$PST" = "attente_confirmation" ] && break
  sleep 2
done
req POST "/payments/$PAY/otp" "" "$PROVIDER_TOKEN"
[ "$CODE" = "202" ] && ok "POST otp intervenant -> 202" || ko "POST otp intervenant -> $CODE $BODY (statut=$PST)"
sleep 1
OTP_P="$(last_payment_otp)"
if [ -n "$OTP_P" ]; then
  req POST "/payments/$PAY/confirm" "{\"otp\":\"$OTP_P\"}" "$PROVIDER_TOKEN"
  [ "$CODE" = "200" ] && ok "confirm intervenant -> 200 (cloture)" || ko "confirm intervenant -> $CODE $BODY"
else
  ko "OTP paiement intervenant introuvable dans les logs"
fi

# --- Reçu --------------------------------------------------------------------
req GET "/payments/$PAY/receipt" "" "$CLIENT_TOKEN"
[ "$CODE" = "200" ] && ok "GET receipt -> 200" || ko "GET receipt -> $CODE $BODY"

req POST "/broadcasting/auth?channel_name=private-mission.$MID&socket_id=1.1" "" "$CLIENT_TOKEN"
[ "$CODE" = "200" ] && ok "broadcasting/auth client -> 200" || ko "broadcasting/auth client -> $CODE $BODY"
req POST "/broadcasting/auth?channel_name=private-mission.$MID&socket_id=1.1" "" "$PROVIDER_TOKEN"
[ "$CODE" = "200" ] && ok "broadcasting/auth intervenant -> 200" || ko "broadcasting/auth intervenant -> $CODE $BODY"

echo "== résultat : $PASS OK, $FAIL FAIL =="
[ "$FAIL" -eq 0 ]

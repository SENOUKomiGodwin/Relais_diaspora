#!/usr/bin/env bash
# smoke-test.sh — scénario de recette automatisé de l'API Relais.
#
# Parcours complet via le frontal (WAF inclus si BASE_URL pointe
# sur le port publié) : inscription, connexion avec OTP, demande,
# offre, attribution, étapes avec preuve image, code de remise,
# message de chat masqué, paiement jusqu'à la clôture.
#
# Prérequis : pile démarrée (`docker compose up -d --build`) et
# comptes de démonstration seedés (AUTO_SEED_DEMO=true).
#
# OTP : les codes ne sont JAMAIS renvoyés par l'API. En
# environnement local ils sont écrits dans les logs du service
# `api` ; le script les récupère via `docker compose logs`.
# Si vous n'êtes pas dans Docker, exportez RELAIS_OTP et
# RELAIS_PAY_OTP_* avant l'appel (voir guide-e2e-api.md).
#
# Usage : BASE_URL=http://localhost:8080 ./scripts/smoke-test.sh
# Code de sortie : 0 si toutes les étapes passent, 1 sinon.

set -u

BASE_URL="${BASE_URL:-http://localhost:8080}"
API="${BASE_URL%/}/api/v1"
PROVIDER_EMAIL="${PROVIDER_EMAIL:-livreur@demo.relais}"
PROVIDER_PASS="${PROVIDER_PASSWORD:-RelaisDemo!2026}"

PASS_COUNT=0
FAIL_COUNT=0
TMPDIR_SCRATCH="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_SCRATCH"' EXIT

json_get() { # json_get <file> <key> : première occurrence "key":"value"
    grep -oE "\"$2\":\"[^\"]+\"" "$1" | head -1 | cut -d'"' -f4
}

step() { # step <nom> <code_http_attendu_min> <code_http> <détail>
    local name="$1" expected="$2" actual="$3" detail="${4:-}"
    if [ "$actual" = "$expected" ]; then
        PASS_COUNT=$((PASS_COUNT + 1))
        printf 'OK   %-52s %s\n' "$name" "$actual"
    else
        FAIL_COUNT=$((FAIL_COUNT + 1))
        printf 'KO   %-52s attendu=%s reçu=%s %s\n' "$name" "$expected" "$actual" "$detail"
    fi
}

# Requête HTTP : corps JSON -> $TMPDIR_SCRATCH/body, code -> stdout.
req() { # req <methode> <chemin> <jeton_ou_vide> <json_ou_vide> [idempotency_key]
    local method="$1" path="$2" token="$3" data="${4:-}" idem="${5:-}"
    local args=(-sS -o "$TMPDIR_SCRATCH/body" -w '%{http_code}' -X "$method" "$API$path"
        -H 'Content-Type: application/json' -H 'Accept: application/json')
    [ -n "$token" ] && args+=(-H "Authorization: Bearer $token")
    [ -n "$idem" ] && args+=(-H "Idempotency-Key: $idem")
    [ -n "$data" ] && args+=(--data "$data")
    curl "${args[@]}"
}

# Requête multipart (preuve image).
req_multipart() { # req_multipart <chemin> <jeton> <status> <note> <fichier>
    local path="$1" token="$2" status="$3" note="$4" file="$5"
    # curl.exe (Windows) ne comprend pas les chemins MSYS /tmp :
    # conversion via cygpath quand il existe.
    if command -v cygpath >/dev/null 2>&1; then
        file="$(cygpath -w "$file")"
    fi
    curl -sS -o "$TMPDIR_SCRATCH/body" -w '%{http_code}' -X POST "$API$path" \
        -H "Authorization: Bearer $token" -H 'Accept: application/json' \
        -F "status=$status" -F "note=$note" -F "proofs[]=@$file;type=image/png"
}

# Dernier OTP journalisé par le service api (login ou paiement).
latest_otp() { # latest_otp <motif>
    local pattern="$1" code=""
    for _ in 1 2 3 4 5; do
        code="$(docker compose -p "${COMPOSE_PROJECT:-relais-diaspora}" logs api --tail=300 2>/dev/null \
            | grep "$pattern" | tail -1 | grep -oE '[0-9]{6}' | tail -1)"
        [ -n "$code" ] && break
        sleep 1
    done
    printf '%s' "$code"
}

login() { # login <email> <password> -> token sur stdout
    local email="$1" pass="$2"
    req POST /auth/login '' "{\"email\":\"$email\",\"password\":\"$pass\"}" >/dev/null
    local otp
    otp="$(latest_otp 'OTP de connexion')"
    if [ -z "$otp" ]; then
        echo "!! OTP de connexion introuvable dans les logs (docker compose -p "${COMPOSE_PROJECT:-relais-diaspora}" logs api)" >&2
        return 1
    fi
    req POST /auth/login '' "{\"email\":\"$email\",\"password\":\"$pass\",\"otp\":\"$otp\"}" >/dev/null
    json_get "$TMPDIR_SCRATCH/body" token
}

payment_otp() { # payment_otp <motif release|receipt> -> code
    local purpose="$1" code=""
    for _ in 1 2 3 4 5; do
        code="$(docker compose -p "${COMPOSE_PROJECT:-relais-diaspora}" logs api --tail=300 2>/dev/null \
            | grep "OTP paiement $purpose" | tail -1 | grep -oE '[0-9]{6}' | tail -1)"
        [ -n "$code" ] && break
        sleep 1
    done
    printf '%s' "$code"
}

echo "== smoke-test : $API =="

# --- 1. Inscription (compte jetable = client du parcours) ---------------
# Pourquoi un compte frais : le moteur de modération restreint un
# compte après 3 détections de coordonnées — le message de chat
# volontairement masqué du parcours en compte pour une. Un compte
# de démonstration partagé finirait restreint après quelques runs.
STAMP="$(date +%s)"
FRESH_EMAIL="fumeur$STAMP@example.com"
FRESH_PASS="MotDePasse!$STAMP"
CODE="$(req POST /auth/register '' "{\"pseudo\":\"fumeur$STAMP\",\"email\":\"$FRESH_EMAIL\",\"phone\":\"+2289${STAMP: -8}\",\"password\":\"$FRESH_PASS\",\"role\":\"client\",\"consent\":true}")"
step 'inscription client' 201 "$CODE"

# --- 2. Connexions OTP ----------------------------------------------------
CLIENT_TOKEN="$(login "$FRESH_EMAIL" "$FRESH_PASS")"
[ -n "$CLIENT_TOKEN" ] && step 'login client + OTP' 200 200 || step 'login client + OTP' 200 000
PROVIDER_TOKEN="$(login "$PROVIDER_EMAIL" "$PROVIDER_PASS")"
[ -n "$PROVIDER_TOKEN" ] && step 'login intervenant + OTP' 200 200 || step 'login intervenant + OTP' 200 000
if [ -z "$CLIENT_TOKEN" ] || [ -z "$PROVIDER_TOKEN" ]; then
    echo 'ABANDON : jeton manquant'
    exit 1
fi

# --- 3. Politique chat (obligatoire avant le premier message) ------------
CODE="$(req POST /me/chat-policy/accept "$CLIENT_TOKEN")"
step 'politique chat client' 200 "$CODE"
CODE="$(req POST /me/chat-policy/accept "$PROVIDER_TOKEN")"
step 'politique chat intervenant' 200 "$CODE"

# --- 4. Demande de course -------------------------------------------------
# NOTE : payloads volontairement en ASCII pur. Un curl sous Windows
# (Git Bash) peut transcoder les littéraux non-ASCII et produire
# du Latin-1 invalide en UTF-8 → 400 du parseur JSON du WAF.
# Les navigateurs envoient de l'UTF-8 correct (vérifié).
CODE="$(req POST /requests "$CLIENT_TOKEN" "{\"type\":\"course\",\"title\":\"Courses marche $STAMP\",\"description\":\"Desc longue pour validation.\",\"location_public\":\"Cotonou, Akpakpa\",\"budget_max_xof\":20000,\"details\":{\"pickup_place\":\"Marche Dantokpa\",\"delivery_place\":\"Domicile\"},\"items\":[{\"label\":\"Riz\",\"quantity\":2}]}")"
step 'publication demande course' 201 "$CODE"
REQUEST_ID="$(json_get "$TMPDIR_SCRATCH/body" id)"

# --- 5. Offre + attribution ----------------------------------------------
CODE="$(req POST "/requests/$REQUEST_ID/offers" "$PROVIDER_TOKEN" '{"price_xof":15000,"delay_hours":24,"message":"Je passe ce soir."}')"
step 'offre intervenant' 201 "$CODE"
OFFER_ID="$(json_get "$TMPDIR_SCRATCH/body" id)"

CODE="$(req POST "/requests/$REQUEST_ID/offers/$OFFER_ID/accept" "$CLIENT_TOKEN")"
step 'acceptation offre' 201 "$CODE"
MISSION_ID="$(json_get "$TMPDIR_SCRATCH/body" id)"
[ -n "$MISSION_ID" ] || MISSION_ID="$(json_get "$TMPDIR_SCRATCH/body" mission_id)"

# --- 6. Étapes de mission (avec preuve image) ----------------------------
CODE="$(req POST "/missions/$MISSION_ID/steps" "$PROVIDER_TOKEN" '{"status":"en_cours","note":"Depart."}')"
step 'étape en_cours' 201 "$CODE"

printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' \
    | base64 -d > "$TMPDIR_SCRATCH/preuve.png"
CODE="$(req_multipart "/missions/$MISSION_ID/steps" "$PROVIDER_TOKEN" preuve_deposee 'Courses achetees.' "$TMPDIR_SCRATCH/preuve.png")"
step 'étape preuve_deposee (image)' 201 "$CODE"

CODE="$(req POST "/missions/$MISSION_ID/steps" "$PROVIDER_TOKEN" '{"status":"en_route","note":"En route."}')"
step 'étape en_route' 201 "$CODE"

# --- 7. Code de remise ----------------------------------------------------
CODE="$(req POST "/missions/$MISSION_ID/delivery-code" "$CLIENT_TOKEN")"
step 'génération code de remise' 200 "$CODE"
DELIVERY_CODE="$(json_get "$TMPDIR_SCRATCH/body" delivery_code)"

CODE="$(req POST "/missions/$MISSION_ID/delivery-code/validate" "$PROVIDER_TOKEN" "{\"code\":\"$DELIVERY_CODE\"}")"
step 'validation code de remise' 200 "$CODE"

# --- 7b. Jeton d'appel audio (mission active, les deux participants) ---
CODE="$(req POST "/missions/$MISSION_ID/call-token" "$CLIENT_TOKEN")"
step 'jeton appel client' 200 "$CODE"
CALL_ROOM="$(json_get "$TMPDIR_SCRATCH/body" room)"
[ -n "$CALL_ROOM" ] && step 'salle UUID non devinable' 200 200 || step 'salle UUID non devinable' 200 000 'room absente'
CODE="$(req POST "/missions/$MISSION_ID/call-token" "$PROVIDER_TOKEN")"
step 'jeton appel intervenant (même salle)' 200 "$CODE"
PROVIDER_ROOM="$(json_get "$TMPDIR_SCRATCH/body" room)"
[ "$PROVIDER_ROOM" = "$CALL_ROOM" ] && step 'même salle pour les deux' 200 200 \
    || step 'même salle pour les deux' 200 000 "rooms différentes"

# --- 8. Chat : message avec coordonnées (doit être masqué, pas bloqué) ---
CODE="$(req POST "/missions/$MISSION_ID/messages" "$CLIENT_TOKEN" '{"body":"Je suis devant chez moi, rappelle-moi au 90 12 34 56."}')"
step 'message chat (coordonnée masquée)' 201 "$CODE"
MASKED="$(grep -o '"was_masked":true' "$TMPDIR_SCRATCH/body" || true)"
if [ -n "$MASKED" ]; then
    step 'masquage de la coordonnée' 200 200
else
    step 'masquage de la coordonnée' 200 000 'was_masked absent'
fi

# --- 9. Paiement avec séquestre (simulateur) ------------------------------
IDEM="smoke-$STAMP"
CODE="$(req POST /payments "$CLIENT_TOKEN" "{\"mission_id\":\"$MISSION_ID\"}" "$IDEM")"
step 'initiation paiement' 201 "$CODE"
PAYMENT_ID="$(json_get "$TMPDIR_SCRATCH/body" id)"

# Le simulateur envoie funds_received en webhook : on attend sequestre.
PAY_STATUS=""
for _ in $(seq 1 15); do
    CODE="$(req GET "/payments/$PAYMENT_ID" "$CLIENT_TOKEN")"
    PAY_STATUS="$(json_get "$TMPDIR_SCRATCH/body" status)"
    [ "$PAY_STATUS" = "sequestre" ] && break
    sleep 1
done
step 'paiement sequestre (webhook)' 200 "$([ "$PAY_STATUS" = sequestre ] && echo 200 || echo 000)"

# OTP client (release) puis confirmation.
CODE="$(req POST "/payments/$PAYMENT_ID/otp" "$CLIENT_TOKEN")"
step 'OTP client (release)' 202 "$CODE"
REL_OTP="$(payment_otp release)"
CODE="$(req POST "/payments/$PAYMENT_ID/confirm" "$CLIENT_TOKEN" "{\"otp\":\"$REL_OTP\"}")"
step 'confirmation client → versement' 200 "$CODE"

# Le simulateur envoie payout_sent : on attend attente_confirmation.
PAY_STATUS=""
for _ in $(seq 1 15); do
    CODE="$(req GET "/payments/$PAYMENT_ID" "$PROVIDER_TOKEN")"
    PAY_STATUS="$(json_get "$TMPDIR_SCRATCH/body" status)"
    [ "$PAY_STATUS" = "attente_confirmation" ] && break
    sleep 1
done
step 'paiement attente_confirmation' 200 "$([ "$PAY_STATUS" = attente_confirmation ] && echo 200 || echo 000)"

CODE="$(req POST "/payments/$PAYMENT_ID/otp" "$PROVIDER_TOKEN")"
step 'OTP intervenant (receipt)' 202 "$CODE"
REC_OTP="$(payment_otp receipt)"
CODE="$(req POST "/payments/$PAYMENT_ID/confirm" "$PROVIDER_TOKEN" "{\"otp\":\"$REC_OTP\"}")"
step 'confirmation intervenant → clôture' 200 "$CODE"

CODE="$(req GET "/missions/$MISSION_ID" "$CLIENT_TOKEN")"
step 'mission confirmee' 200 "$CODE"
MISSION_STATUS="$(json_get "$TMPDIR_SCRATCH/body" status)"
[ "$MISSION_STATUS" = "confirmee" ] && step 'statut mission = confirmee' 200 200 \
    || step 'statut mission = confirmee' 200 000 "statut=$MISSION_STATUS"

CODE="$(req GET "/payments/$PAYMENT_ID/receipt" "$CLIENT_TOKEN")"
step 'reçu de paiement' 200 "$CODE"

echo "----------------------------------------"
echo "Résultat : $PASS_COUNT OK, $FAIL_COUNT KO"
[ "$FAIL_COUNT" -eq 0 ]

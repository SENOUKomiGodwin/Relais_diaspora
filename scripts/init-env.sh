#!/usr/bin/env bash
# init-env.sh — prépare .env pour un démarrage depuis un clone.
# Linux / macOS / Git Bash (Windows).
#
# - copie .env.example -> .env si absent (n'écrase jamais un .env
#   existant) ;
# - génère les secrets vides (APP_KEY, DB_PASSWORD, REDIS_PASSWORD,
#   REVERB_APP_KEY/SECRET, LIVEKIT_API_KEY, PSP_WEBHOOK_SECRET) ;
# - AUTO_MIGRATE=true et AUTO_SEED_DEMO=true sont déjà dans
#   .env.example pour la livraison : la pile démarre migrée et
#   seedée (comptes de démonstration) avec `docker compose up`.
#
# Usage : ./scripts/init-env.sh

set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
EXAMPLE="$ROOT/.env.example"

if [ -f "$ENV_FILE" ]; then
    echo ".env existe déjà — rien à faire."
    exit 0
fi

cp "$EXAMPLE" "$ENV_FILE"
echo ".env créé depuis .env.example"

rand_hex() { openssl rand -hex "${1:-24}" 2>/dev/null || head -c "${1:-24}" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
rand_b64() { openssl rand -base64 32 2>/dev/null || head -c 32 /dev/urandom | base64 | tr -d '\n'; }

set_env() { # set_env <CLE> <VALEUR> : remplace la ligne KEY=... ou l'ajoute
    if grep -q "^$1=" "$ENV_FILE"; then
        # Échappement minimal : les valeurs générées sont hex/base64.
        sed -i.bak "s|^$1=.*|$1=$2|" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
    else
        printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"
    fi
}

# APP_KEY : format Laravel « base64:… » (32 octets).
if ! grep -q '^APP_KEY=base64:' "$ENV_FILE"; then
    set_env APP_KEY "base64:$(rand_b64)"
fi
set_env DB_PASSWORD "$(rand_hex 24)"
set_env REDIS_PASSWORD "$(rand_hex 24)"
set_env REVERB_APP_KEY "$(rand_hex 20)"
set_env REVERB_APP_SECRET "$(rand_hex 20)"
set_env LIVEKIT_API_KEY "$(rand_hex 20)"
# LIVEKIT_API_SECRET a déjà une valeur d'exemple ≥ 32 car. dans
# .env.example : on la régénère quand même (jamais de secret partagé).
set_env LIVEKIT_API_SECRET "$(rand_hex 32)"
set_env PSP_WEBHOOK_SECRET "$(rand_hex 32)"

echo "Secrets générés. Prochaines étapes :"
echo "  docker compose up -d --build"
echo "  ./scripts/smoke-test.sh   # recette complète"

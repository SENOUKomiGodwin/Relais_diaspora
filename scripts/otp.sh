#!/usr/bin/env bash
# otp.sh — affiche le dernier code OTP de connexion journalisé par l'API.
#
# Le code n'est écrit dans les logs du service `api` qu'en APP_ENV=local
# (comportement volontaire : jamais de code en production).
#
# Usage : ./scripts/otp.sh   (depuis la racine du dépôt, pile démarrée)

set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

CODE="$(docker compose logs api --since 15m 2>/dev/null \
  | grep -oE 'OTP de connexion[^:]*: [0-9]+' \
  | tail -1 \
  | grep -oE '[0-9]+$' || true)"

if [ -z "$CODE" ]; then
  echo "Aucun code OTP récent dans les logs de l'API." >&2
  echo "Vérifiez que la pile tourne (docker compose ps) et que APP_ENV=local." >&2
  exit 1
fi

echo "$CODE"

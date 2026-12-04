#!/bin/sh
# Point d'entrée du conteneur Laravel.
#
# - AUTO_MIGRATE=true   : exécute `php artisan migrate --force` avant de
#   démarrer le processus demandé. Activé uniquement sur le service `api`
#   dans docker-compose.yml pour éviter que worker/reverb/scheduler ne
#   migrent en même temps.
# - AUTO_SEED_DEMO=true : exécute `php artisan db:seed --force` (settings
#   + comptes de démonstration). Idempotent : les seeders utilisent
#   firstOrCreate/updateOrInsert, un redémarrage ne duplique rien.
# - La commande est ensuite transmise telle quelle (php-fpm, php artisan …).
set -e

if [ "${AUTO_MIGRATE:-false}" = "true" ]; then
    echo "[entrypoint] AUTO_MIGRATE=true : lancement des migrations…"
    php artisan migrate --force
    echo "[entrypoint] Migrations terminées."
fi

if [ "${AUTO_SEED_DEMO:-false}" = "true" ]; then
    echo "[entrypoint] AUTO_SEED_DEMO=true : seed des données de démonstration…"
    php artisan db:seed --force
    echo "[entrypoint] Seed terminé."
fi

exec "$@"

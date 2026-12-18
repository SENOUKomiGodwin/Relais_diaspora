#!/usr/bin/env bash
# rebuild-front.sh — reconstruit l'image Nginx (PWA) et redémarre le WAF.
#
# À utiliser après toute modification de frontend/ quand la pile
# tourne via Docker (le volume frontend/dist n'est plus monté :
# l'image contient le build). Le redémarrage du WAF est nécessaire :
# ModSecurity résout l'upstream nginx une seule fois au démarrage.
#
# Usage : ./scripts/rebuild-front.sh

set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "[rebuild-front] build de l'image frontend…"
docker compose up -d --build nginx

echo "[rebuild-front] attente de l'état sain de nginx…"
for i in $(seq 1 30); do
  status="$(docker inspect -f '{{.State.Health.Status}}' relais-diaspora-nginx-1 2>/dev/null || echo starting)"
  [ "$status" = "healthy" ] && break
  sleep 2
done

echo "[rebuild-front] redémarrage du WAF (upstream nginx résolu au boot)…"
docker compose restart waf

echo "[rebuild-front] terminé. Vérifiez : curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/"

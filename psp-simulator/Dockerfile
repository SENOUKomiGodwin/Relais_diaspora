FROM php:8.4-cli-alpine

# PHP built-in server : aucun framework, aucune dépendance.
# `php -S` écoute sur toutes les interfaces du conteneur mais seul
# le réseau Docker `app` y accède (aucun port publié dans compose).

WORKDIR /app
COPY index.php /app/index.php

USER www-data
ENV PSP_PORT=8080
EXPOSE 8080

# `0.0.0.0` explicite : `php -S` refuse par défaut d'écouter hors
# localhost, ce qui rendrait le service injoignable par l'API.
CMD ["php", "-S", "0.0.0.0:8080", "index.php"]

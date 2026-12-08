# syntax=docker/dockerfile:1

# Image de base épinglée : PHP 8.4 + php-fpm sur Alpine.
ARG PHP_IMAGE=php:8.4-fpm-alpine

FROM ${PHP_IMAGE} AS base

ARG COMPOSER_VERSION=2.11.3
ARG REDIS_EXT_VERSION=6.3.0

# Outils de build des extensions + dépendances système minimales.
# libpng/libjpeg-turbo/freetype/libwebp : requis pour compiler et
# faire fonctionner l'extension gd (ré-encodage des preuves J4,
# suppression des métadonnées EXIF/GPS — voir StoreProofFile).
RUN apk add --no-cache --virtual .build-deps $PHPIZE_DEPS linux-headers \
        libpq-dev icu-dev libzip-dev oniguruma-dev curl-dev \
        libpng-dev libjpeg-turbo-dev freetype-dev libwebp-dev \
    && apk add --no-cache bash curl git unzip libpq icu-libs oniguruma libzip curl \
        libpng libjpeg-turbo freetype libwebp \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" pdo_pgsql bcmath intl zip pcntl opcache \
        mbstring curl fileinfo gd \
    && pecl install "redis-${REDIS_EXT_VERSION}" \
    && docker-php-ext-enable redis \
    && curl -fsSL "https://getcomposer.org/download/${COMPOSER_VERSION}/composer.phar" -o /usr/local/bin/composer \
    && chmod +x /usr/local/bin/composer \
    && apk del .build-deps

# ---------------------------------------------------------------------------
# deps : dépendances Composer installées depuis composer.lock seul
# (--no-scripts : les scripts Laravel, dont package:discover, sont exécutés
# dans l'étape runtime où le code est présent). Deux variantes :
# deps-prod sans dev-deps (Pest, Larastan, Pint), deps-dev avec.
# ---------------------------------------------------------------------------
FROM base AS deps-prod
WORKDIR /var/www/html
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-interaction --prefer-dist \
        --no-progress --optimize-autoloader

FROM base AS deps-dev
WORKDIR /var/www/html
COPY composer.json composer.lock ./
RUN composer install --no-scripts --no-interaction --prefer-dist \
        --no-progress --optimize-autoloader

# ---------------------------------------------------------------------------
# runtime : image finale autonome — code + dépendances de production copiés
# dedans, utilisateur non root (uid 1000), php-fpm :9000.
# C'est cette cible que docker-compose.yml (base) construit.
# ---------------------------------------------------------------------------
FROM base AS runtime

ARG APP_UID=1000
ARG APP_GID=1000

# Utilisateur applicatif uid/gid 1000 (exigé par docker-compose.yml).
RUN addgroup -g ${APP_GID} app \
    && adduser -u ${APP_UID} -G app -D -h /var/www/html app

WORKDIR /var/www/html

# vendor depuis deps-prod, puis le code de l'application.
COPY --chown=app:app --from=deps-prod /var/www/html/vendor ./vendor
COPY --chown=app:app . .

# Dossiers d'écriture Laravel appartenant à uid 1000 DANS l'image :
# storage/app/private est un volume nommé (données), le reste vit dans
# l'image en mode déploiement.
RUN mkdir -p storage/app/private storage/framework/cache storage/framework/sessions \
        storage/framework/views storage/logs bootstrap/cache \
    && chown -R app:app storage bootstrap/cache

# Découverte des packages Laravel (équivalent du script
# post-autoload-dump sauté par --no-scripts), exécuté en root puis
# propriété rendue à app.
RUN php artisan package:discover --ansi \
    && chown -R app:app bootstrap/cache storage

# php-fpm tourne sous uid 1000 : le pool doit pointer vers le même utilisateur.
RUN sed -i 's/^user = www-data/user = app/; s/^group = www-data/group = app/' \
        /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^;listen.owner = www-data/listen.owner = app/; s/^;listen.group = www-data/listen.group = app/' \
        /usr/local/etc/php-fpm.d/www.conf

# Point d'entrée : migrations (AUTO_MIGRATE) et seed de démo
# (AUTO_SEED_DEMO) optionnels, puis la commande demandée.
COPY --chown=app:app docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER app

EXPOSE 9000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["php-fpm"]

# ---------------------------------------------------------------------------
# dev : même image que runtime mais avec les dépendances de développement
# (Pest, Larastan, Pint). Utilisée via docker-compose.dev.yml qui monte
# en plus le code source : le code de l'image est alors masqué par le
# montage, seul vendor (avec dev-deps) et les dossiers d'écriture comptent.
# ---------------------------------------------------------------------------
FROM runtime AS dev
USER root
RUN rm -rf /var/www/html/vendor
COPY --chown=app:app --from=deps-dev /var/www/html/vendor /var/www/html/vendor
USER app

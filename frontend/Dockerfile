# syntax=docker/dockerfile:1

# Étape 1 : construction de la PWA avec Node 24 (LTS)
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# L'API est servie par le même domaine (/api/v1 via le WAF + nginx)
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

# Étape 2 : même image Nginx non-root que le service `nginx` du compose.
# Seuls les fichiers statiques sont ajoutés ; la configuration et les
# volumes du service restent gérés par docker-compose.yml.
FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY --from=build /app/dist /usr/share/nginx/html

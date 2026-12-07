# syntax=docker/dockerfile:1
# Dockerfile multi-stage : base → deps → dev | build → prod / staging

# Alpine épinglé : à partir de 3.25, `postgresql16-client` n'existe plus (seulement 17+), alors que le
# serveur est en PostgreSQL 16 (pg_dump / pg_restore de la sauvegarde doivent être de la même version).
FROM node:22-alpine3.24 AS base

ARG USER_ID=10001
ARG GROUP_ID=10001

ENV TZ=Europe/Brussels \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PNPM_HOME=/home/app/.pnpm \
    PATH=/home/app/.pnpm:$PATH

RUN apk add --no-cache tzdata dumb-init libc6-compat postgresql16-client \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

# Utilisateur `app` aligné sur l'hôte (volumes montés en dev)
RUN (getent group ${GROUP_ID} >/dev/null || addgroup -g ${GROUP_ID} app) \
    && GROUP_NAME=$(getent group ${GROUP_ID} | cut -d: -f1) \
    && (getent passwd ${USER_ID} >/dev/null && deluser $(getent passwd ${USER_ID} | cut -d: -f1) || true) \
    && adduser -D -u ${USER_ID} -G ${GROUP_NAME} -h /home/app app

RUN corepack enable

# Code dans /app, HOME de l'utilisateur dans /home/app (store pnpm, caches) : séparés du volume monté en dev.
RUN mkdir -p /app && chown -R app /app /home/app
WORKDIR /app
USER app

# --- Dépendances ---
FROM base AS deps
COPY --chown=app package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack install && pnpm install --frozen-lockfile && mkdir -p .next data

# --- Dev : sources montées en volume ---
FROM deps AS dev
EXPOSE 3000
CMD ["sh", "init.sh", "dev"]

# --- Build de production ---
FROM deps AS build
COPY --chown=app . .
ENV NODE_ENV=production SKIP_ENV_VALIDATION=1
RUN pnpm build

# --- Image d'exécution minimale ---
FROM base AS runtime
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 APP_VERSION=$APP_VERSION
COPY --from=build --chown=app /app/.next/standalone ./
COPY --from=build --chown=app /app/.next/static ./.next/static
COPY --from=build --chown=app /app/public ./public
COPY --from=build --chown=app /app/drizzle ./drizzle
COPY --from=build --chown=app /app/dist-scripts ./dist-scripts
COPY --chown=app init.sh ./init.sh
# Tâches planifiées (service `cron` du compose de prod) : péremption quotidienne, sauvegarde complète
# (`dist-scripts/backup.mjs` : base + photos ; pg_dump / pg_restore / psql via postgresql16-client).
COPY --chown=app scripts/lib-schedule.sh scripts/run-daily-jobs.sh scripts/run-database-backup.sh ./scripts/
RUN mkdir -p /app/data/uploads
EXPOSE 3000

FROM runtime AS staging
CMD ["sh", "init.sh", "staging"]

FROM runtime AS prod
CMD ["sh", "init.sh", "prod"]

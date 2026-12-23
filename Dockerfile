# syntax=docker/dockerfile:1

# ---- construction -----------------------------------------------------------
# Cette étape tourne sur la plateforme de la machine qui construit : la sortie de Nitro est du
# simple JavaScript, donc une seule construction sert à toutes les plateformes (amd64, arm64).
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app

# Derrière un proxy qui intercepte TLS, donner son autorité : --secret id=extra_ca,src=/chemin/ca.pem
# (les arguments HTTP(S)_PROXY sont pris en compte tout seuls et ne restent pas dans l'image).

# Télécharge les dépendances d'après le seul lockfile : cette couche resert tant qu'il ne change pas.
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi && \
    corepack enable && pnpm config set store-dir /pnpm/store && pnpm fetch --frozen-lockfile

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    corepack enable && pnpm config set store-dir /pnpm/store && \
    pnpm install --offline --frozen-lockfile && pnpm build

# ---- exécution --------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
WORKDIR /app

# La sortie de Nitro se suffit à elle-même : pas de node_modules à l'exécution.
COPY --from=build --chown=node:node /app/.output ./.output
# Cache des couvertures de /api/img (voir nuxt.config.ts → nitro.storage).
RUN mkdir -p .data/img-cache && chown -R node:node .data
VOLUME ["/app/.data"]

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]

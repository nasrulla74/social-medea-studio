FROM node:24-bookworm-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN npm install --global pnpm@10.34.9

WORKDIR /app

FROM base AS build

COPY . .

RUN pnpm install \
    --frozen-lockfile \
    --filter @social-medea/api...

RUN pnpm --filter @social-medea/shared-types run build

RUN pnpm --filter @social-medea/database run build

RUN pnpm --filter @social-medea/api run build

FROM base AS runtime

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001
ENV ENABLE_DEVELOPMENT_API=false

COPY --from=build --chown=node:node /app /app

USER node

WORKDIR /app/apps/api

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s \
    --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3001/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]

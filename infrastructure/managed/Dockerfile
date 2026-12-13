# Use one build layer to limit temporary disk use on the managed 40 GB VPS.
FROM node:24-bookworm-slim
RUN --mount=type=bind,target=/source --mount=type=secret,id=build_ca \
    set -eu; \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends openssl ca-certificates; \
    npm install --global pnpm@10.34.9; \
    mkdir /app; cd /app; \
    cp -R /source/apps /source/packages /source/package.json /source/pnpm-lock.yaml /source/pnpm-workspace.yaml .; \
    pnpm install --frozen-lockfile --filter @social-medea/api...; \
    pnpm --filter @social-medea/shared-types run build; \
    pnpm --filter @social-medea/database run build; \
    pnpm --filter @social-medea/api run build; \
    rm -rf /root/.npm /root/.local/share/pnpm/store /var/lib/apt/lists/*; \
    chmod -R a+rX /app
ENV NODE_ENV=production HOST=127.0.0.1 PORT=3001 ENABLE_DEVELOPMENT_API=false
USER node
WORKDIR /app/apps/api
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
    CMD node -e "fetch('http://127.0.0.1:3001/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]

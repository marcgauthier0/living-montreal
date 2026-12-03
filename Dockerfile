# syntax=docker/dockerfile:1
# Vector tiles are read locally from atlas/. Vite bundles the map and fonts.
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci
COPY tsconfig.json ./
COPY shared shared
COPY registry registry
COPY atlas atlas
COPY server server
COPY tests tests
COPY web web
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=data NODE_OPTIONS=--max-old-space-size=640
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node server server
COPY --chown=node:node shared shared
COPY --chown=node:node registry registry
COPY --chown=node:node atlas atlas
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 8787
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health').then(r=>r.ok?r.json():process.exit(1)).then(h=>process.exit(h.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "tsx", "server/src/main.ts"]

# Multi-stage build: compile the static app, then run it behind a small
# Node/Express server (server/index.mjs) that both serves the built SPA and
# exposes the generic /proxy relay (needed for any user's own Calibre Web
# server, not just one fixed at build time — see server/index.mjs and
# opdsCalibreClient.ts for why a static-only + nginx deploy isn't enough
# anymore).

FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# Real-server build by default: VITE_USE_MOCK_API=false ships mocks/*
# (jszip/pdf-lib/msw) out of the bundle entirely (see vite.config.ts's
# manualChunks — that chunk is only ever fetched if the mock code path
# actually runs, which it never does with this flag off).
ENV VITE_USE_MOCK_API=false
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY --from=build /app/dist ./dist

EXPOSE 3000
CMD ["node", "server/index.mjs"]

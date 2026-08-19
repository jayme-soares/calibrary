# Multi-stage build: compile the static app, then serve it with nginx.
# No Node runtime is needed at runtime — this is the recommended default
# deploy path (see docs/DEPLOY.md for the alternative Node/Express path,
# only needed if you later add a server-side reverse proxy in Node instead
# of nginx).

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

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

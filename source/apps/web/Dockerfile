# Image of the web app (F-03): the Next.js standalone output on Node.js 24 LTS.
# Build context is the npm workspace root `source/`:
#   docker build -f source/apps/web/Dockerfile source/   (from the repository root)
# No secret is passed at build time; the app reads its settings from the
# environment of the Container App at run time.

FROM node:24.23.0-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install from the lock file first, so the layer is reused while dependencies are unchanged.
COPY package.json package-lock.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/jobs/package.json apps/jobs/
COPY packages/core/package.json packages/core/
COPY packages/server/package.json packages/server/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build:packages \
  && npm run build -w @wcs/web \
  && mkdir -p apps/web/public

FROM node:24.23.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  PORT=3000 \
  HOSTNAME=0.0.0.0

# The standalone output is traced from `source/`, so server.js sits at apps/web/server.js.
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

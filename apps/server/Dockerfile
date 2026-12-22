# syntax=docker/dockerfile:1.6

#
# NOTE: This Dockerfile is built with the *repo root* as the build context
# (see apps/server/compose.yml). This is required so Bun workspaces like
# packages/http-client resolve during `bun install`.
#

FROM oven/bun:1.4.4 AS deps
WORKDIR /app

# Copy only the workspace manifests first for better layer caching.
COPY package.json bun.lock .npmrc bunfig.toml ./
COPY patches ./patches
COPY tooling ./tooling
COPY apps/extension/package.json apps/extension/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/website/package.json apps/website/package.json
COPY packages/cli/package.json packages/cli/package.json
COPY packages/history-chart/package.json packages/history-chart/package.json
COPY packages/http-client/package.json packages/http-client/package.json

# The workspace install also resolves the website's licensed @hugeicons-pro
# scope (bunfig.toml), so it needs that key even though the server never uses it.
RUN --mount=type=secret,id=github_packages_token,required=true \
    --mount=type=secret,id=hugeicons_license_key,required=true \
    MERCHBASE_GITHUB_NPM_TOKEN="$(cat /run/secrets/github_packages_token)" \
    MERCHBASE_HUGEICONS_LICENSE_KEY="$(cat /run/secrets/hugeicons_license_key)" \
    bun install --frozen-lockfile --ignore-scripts

FROM deps AS build
WORKDIR /app
COPY . .

ARG BUILD_REVISION

# Build only the server workspace.
RUN bun run --filter @rankwrangler/server build

FROM node:24.22.2-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache dumb-init \
  && addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nodejs

# Node modules from Bun install (includes workspace links).
COPY --from=deps /app/node_modules ./node_modules

# Preserve Bun's workspace links alongside the server artifact. The server
# workspace links resolve through the root `.bun` store.
COPY --from=deps /app/apps/server/node_modules ./apps/server/node_modules

# Minimal runtime artifacts from the server workspace.
COPY --from=build /app/apps/server/package.json ./apps/server/package.json
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/server/drizzle ./apps/server/drizzle

RUN cd /app/apps/server && node --input-type=module -e \
    'import sharp from "sharp"; await sharp({create:{width:2,height:2,channels:4,background:"red"}}).png().toBuffer();'

USER nodejs

WORKDIR /app/apps/server

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health/live').then(res=>process.exit(res.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]

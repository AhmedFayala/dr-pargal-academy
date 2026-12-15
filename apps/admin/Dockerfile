# Admin SPA static bundle. Base digest is pinned; the build context is the repository root.
FROM node:26.12.0-bookworm-slim@sha256:742a0fe7320e09e0321222b68165e6ac731d30470e7ea7f98f9bfc3a6e1034fe AS build

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN if ! command -v corepack >/dev/null 2>&1; then npm install --global corepack@0.37.0; fi \
    && corepack enable

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @dr-pargal/admin... build

FROM scratch AS dist
COPY --from=build /app/apps/admin/dist /dist

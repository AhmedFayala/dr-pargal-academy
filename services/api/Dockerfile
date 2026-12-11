# API image. Base digest is pinned; the build context is the repository root.
FROM node:26.12.0-bookworm-slim@sha256:742a0fe7320e09e0321222b68165e6ac731d30470e7ea7f98f9bfc3a6e1034fe AS build

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN if ! command -v corepack >/dev/null 2>&1; then npm install --global corepack@0.37.0; fi \
    && corepack enable

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @dr-pargal/api... build

FROM node:26.12.0-bookworm-slim@sha256:742a0fe7320e09e0321222b68165e6ac731d30470e7ea7f98f9bfc3a6e1034fe AS runtime

ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
USER node
EXPOSE 3000
CMD ["node", "services/api/dist/index.js"]

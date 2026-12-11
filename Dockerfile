# syntax=docker/dockerfile:1
# Empty unless compose.yaml supplies the checkout's .git as the "git" build context
FROM scratch AS git

FROM node:26.14.0-alpine3.24@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS build
# PocketBase is fetched from the official PocketBase release and verified against the
# release's checksums.txt. Bump PB_VERSION deliberately (not tracked by Dependabot).
ARG PB_VERSION=0.43.1
ARG TARGETARCH
# Set by the release workflow (tag without "v") and CI; empty = "dev"
ARG APP_VERSION=
ARG GIT_SHA=
WORKDIR /src
RUN set -eu; \
    arch="${TARGETARCH:-amd64}"; \
    base="https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v${PB_VERSION}"; \
    zip="pocketbase_${PB_VERSION}_linux_${arch}.zip"; \
    wget -q "${base}/${zip}" "${base}/checksums.txt"; \
    grep " ${zip}\$" checksums.txt > expected.sha256; \
    test -s expected.sha256; \
    sha256sum -c expected.sha256; \
    unzip -q "${zip}" pocketbase -d /out; \
    chmod 0755 /out/pocketbase
COPY package.json Dockerfile ./
COPY scripts ./scripts
COPY pb_public ./pb_public
COPY pb_hooks ./pb_hooks
COPY pb_migrations ./pb_migrations
RUN --mount=type=bind,from=git,target=/git \
    OUT_DIR=/out/app APP_VERSION="${APP_VERSION}" GIT_SHA="${GIT_SHA}" GIT_DIR=/git node scripts/build.mjs web

FROM node:26.14.0-alpine3.24@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f
ENV PORT=8080 TZ=UTC
WORKDIR /app
# Runtime is the static PocketBase binary; drop Node and package managers entirely.
# Pull Alpine security fixes released after the pinned digest (Trivy gate).
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/node /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/include/node /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && apk upgrade --no-cache \
 && apk add --no-cache ca-certificates tzdata \
 && mkdir -p /data && chown node:node /data
# Files owned by root, process runs as non-root: app cannot modify itself
COPY --from=build /out/pocketbase ./pocketbase
COPY --from=build /out/app/pb_public ./pb_public
COPY --from=build /out/app/pb_hooks ./pb_hooks
COPY --from=build /out/app/pb_migrations ./pb_migrations
COPY --from=build /out/app/build.json ./build.json
COPY docker-entrypoint.sh ./docker-entrypoint.sh
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health || exit 1
ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]

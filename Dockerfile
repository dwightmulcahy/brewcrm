# syntax=docker/dockerfile:1
# Empty unless compose.yaml supplies the checkout's .git as the "git" build context
FROM scratch AS git

FROM --platform=$BUILDPLATFORM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392 AS build
# The upstream 0.43.1 release binary still bundles x/net v0.63.0.
# Build the same upstream entry point from checksum-pinned modules.
ARG PB_VERSION=0.43.1
ARG BUILDARCH
ARG TARGETARCH
WORKDIR /runtime
RUN set -eu; \
    case "$BUILDARCH" in \
      amd64) sha=174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91 ;; \
      arm64) sha=6646f0fca41f88090aef3ebbfc2b93a80b33c329f16f8a140302809eea0ebbdb ;; \
      *) exit 1 ;; \
    esac; \
    wget -q "https://dl.google.com/go/go1.27.5.linux-${BUILDARCH}.tar.gz" -O go.tar.gz; \
    echo "$sha  go.tar.gz" | sha256sum -c -; \
    tar -C /usr/local -xzf go.tar.gz; \
    rm go.tar.gz
ENV PATH="/usr/local/go/bin:${PATH}" GOTOOLCHAIN=local
COPY scripts/runtime/go.mod scripts/runtime/go.sum ./
RUN set -eu; \
    module=ganigeorgiev.com/pocketbase/pocketbase; \
    test "$(go list -m -f '{{.Version}}' "$module")" = "v$PB_VERSION"; \
    CGO_ENABLED=0 GOOS=linux GOARCH="$TARGETARCH" go build -mod=readonly -trimpath \
      -ldflags="-s -w -X $module.Version=$PB_VERSION" -o /out/pocketbase "$module/examples/base"; \
    go mod verify; \
    go version -m /out/pocketbase | grep -Eq 'dep[[:space:]]+golang.org/x/net[[:space:]]+v0\.64\.0[[:space:]]'
ARG APP_VERSION=
ARG GIT_SHA=
WORKDIR /src
COPY package.json Dockerfile ./
COPY scripts ./scripts
COPY pb_public ./pb_public
COPY pb_hooks ./pb_hooks
COPY pb_migrations ./pb_migrations
RUN --mount=type=bind,from=git,target=/git \
    OUT_DIR=/out/app APP_VERSION="${APP_VERSION}" GIT_SHA="${GIT_SHA}" GIT_DIR=/git node scripts/build.mjs web

FROM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392
ENV PORT=8080 TZ=UTC
WORKDIR /app
# Runtime is the static PocketBase binary; drop Node and package managers entirely.
# Pull Alpine security fixes released after the pinned digest (Trivy gate).
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/node /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/include/node /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && apk upgrade --no-cache \
 && if [ "$(apk --print-arch)" = aarch64 ] && ! apk add --no-cache 'busybox>=1.37.0-r35'; then \
      base=https://dl-cdn.alpinelinux.org/alpine/v3.24/main/aarch64; \
      mkdir /tmp/patches && for pkg in busybox busybox-binsh ssl_client; do \
        wget -O "/tmp/patches/$pkg.apk" "$base/$pkg-1.37.0-r35.apk" || exit 1; \
      done && apk add --no-cache /tmp/patches/*.apk && rm -rf /tmp/patches; \
    fi \
 && apk add --no-cache ca-certificates tzdata 'busybox>=1.37.0-r35' 'busybox-binsh>=1.37.0-r35' 'ssl_client>=1.37.0-r35' \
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

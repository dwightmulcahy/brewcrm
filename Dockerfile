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

FROM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392 AS runtime_files
# Populate a clean target architecture root with signed Alpine packages.
# Keep the package database for image scanning. Only the build stage needs apk.
RUN mkdir -p /rootfs/etc/apk /rootfs/data /rootfs/tmp \
 && cp -r /etc/apk/keys /etc/apk/repositories /rootfs/etc/apk/ \
 && apk --root /rootfs --initdb --no-cache --no-scripts add \
      '!busybox' dash coreutils sed curl ca-certificates-bundle tzdata alpine-release \
 && ln -sf /bin/dash /rootfs/bin/sh \
 && printf 'node:x:1000:1000:node:/app:/bin/sh\n' > /rootfs/etc/passwd \
 && printf 'node:x:1000:\n' > /rootfs/etc/group \
 && chmod 1777 /rootfs/tmp && chown 1000:1000 /rootfs/data

FROM scratch
COPY --from=runtime_files /rootfs/ /
ENV PORT=8080 TZ=UTC
WORKDIR /app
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
  CMD curl -fsS http://127.0.0.1:8080/health || exit 1
ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]

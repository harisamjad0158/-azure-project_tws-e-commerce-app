# syntax=docker/dockerfile:1

ARG MONGO_BASE=docker.io/library/mongo@sha256:409c6c0c62512e19f2b24460e17d5114ed147d555ef4b782d72c902cb816c81c
FROM ${MONGO_BASE} AS mongo-base

USER root

RUN set -eux; \
    apt-get update; \
    apt-mark manual mongodb-org-server mongodb-mongosh; \
    apt-get install -y --no-install-recommends \
        --only-upgrade login passwd; \
    apt-get remove -y mongodb-database-tools; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*; \
    command -v mongod; \
    command -v mongosh; \
    command -v gosu; \
    mongod --version; \
    mongosh --version; \
    test ! -e /usr/bin/mongodump; \
    test ! -e /usr/bin/mongorestore

LABEL org.opencontainers.image.title="EasyShop MongoDB"
LABEL org.opencontainers.image.version="8.0.40-hardened-r1"
LABEL org.opencontainers.image.description="MongoDB runtime with reduced administration tooling"



FROM golang:1.26.12-bookworm@sha256:d82c8c8dab5c865232fec0667bc1d1e7796800739ec1cac0c9ba88dd744adeb0 AS gosu-builder

WORKDIR /src

ENV GOTOOLCHAIN=local
ENV CGO_ENABLED=0

RUN git clone --depth 1 --branch 1.19 \
    https://github.com/tianon/gosu.git .

RUN test "$(git rev-parse HEAD)" = "6456aaa0f3c854d199d0f037f068eb97515b7513"

RUN go mod download && \
    go mod verify && \
    go build -trimpath \
        -ldflags="-s -w" \
        -o /out/gosu .

RUN /out/gosu --version && \
    go version -m /out/gosu

FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS yaml-builder

WORKDIR /build

RUN npm init -y && \
    npm install --save-exact \
        --ignore-scripts \
        --no-audit \
        --no-fund \
        js-yaml@3.15.2

RUN node -e "const y=require('js-yaml'); if(y.safeLoad('enabled: true').enabled!==true)process.exit(1); console.log(require('js-yaml/package.json').version)"

RUN npm ls --all

FROM mongo-base AS runtime

USER root

COPY --from=gosu-builder /out/gosu /usr/local/bin/gosu

RUN chmod 0755 /usr/local/bin/gosu && \
    gosu --version && \
    gosu mongodb id

RUN rm -rf /opt/js-yaml

COPY --from=yaml-builder \
    /build/node_modules/js-yaml/ /opt/js-yaml/

COPY --from=yaml-builder \
    /build/node_modules/ /opt/js-yaml/node_modules/

RUN rm -rf /opt/js-yaml/node_modules/js-yaml

COPY --from=yaml-builder /build/node_modules/js-yaml/dist/js-yaml.js /js-yaml.js

RUN mongosh --norc --nodb --quiet --eval "load('/js-yaml.js'); if(jsyaml.load('enabled: true').enabled !== true) quit(1); print('YAML runtime test passed')"

RUN mongod --version && mongosh --version

LABEL org.opencontainers.image.title="EasyShop MongoDB"
LABEL org.opencontainers.image.version="8.0.40-hardened-r2"
LABEL org.opencontainers.image.description="MongoDB with patched privilege helper and YAML parser"

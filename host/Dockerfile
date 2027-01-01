# Inerwork Host in a container: the place your agents work, with Claude Code
# and Codex signed in by you inside it. Build from the repository root:
#
#   docker build -f host/Dockerfile -t inerwork-host .
#
# The adapters are the same pinned versions the desktop app installs
# (desktop/runtime/package-lock.json). Sign-ins and the host's pairing live in
# the /home/inerwork volume; the shared work lives in /work.
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git openssh-client ripgrep procps tini \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --uid 10001 --shell /bin/bash inerwork

COPY desktop/runtime/package.json desktop/runtime/package-lock.json /opt/inerwork-host/runtime/
RUN cd /opt/inerwork-host/runtime \
  && npm ci --ignore-scripts --include=optional --no-audit --no-fund \
  && npm cache clean --force
COPY desktop/runtime/platform-bridge.mts desktop/runtime/platform-http.mjs /opt/inerwork-host/runtime/

COPY host/package.json /opt/inerwork-host/package.json
COPY host/bin /opt/inerwork-host/bin
COPY host/src /opt/inerwork-host/src
COPY LICENSE NOTICE /opt/inerwork-host/
RUN ln -s /opt/inerwork-host/bin/inerwork-host.mjs /usr/local/bin/inerwork-host \
  && mkdir -p /work && chown inerwork:inerwork /work

ENV INERWORK_HOST_RUNTIME=/opt/inerwork-host/runtime \
    INERWORK_HOST_HOME=/home/inerwork/.config/inerwork-host \
    INERWORK_HOST_SHARES=/work:full_access \
    INERWORK_HOST_MANAGED=1 \
    PATH=/opt/inerwork-host/runtime/node_modules/.bin:$PATH

USER inerwork
WORKDIR /work
VOLUME ["/home/inerwork", "/work"]
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["inerwork-host", "serve", "--wait"]

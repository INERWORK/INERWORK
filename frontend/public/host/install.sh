#!/usr/bin/env bash
#
# Connect this machine to Inerwork, so your agents can work on it. The console
# shows the whole command under Settings > Servers > Add a server:
#
#   curl -fsSL https://TU-INERWORK/host/install.sh | bash -s -- https://TU-INERWORK CODIGO
#
# Linux or macOS. It downloads Inerwork Host from your own console and, if this
# machine has no Node 22 or later, a private copy of Node from nodejs.org, checked
# against its published checksums. Nothing listens on this machine afterwards: the
# host dials out to your server.
#
# Run as root on Linux, it creates the account `inerwork` and runs everything as
# it, so agents never work as root. Otherwise it runs as you.
set -euo pipefail

die() { printf '\n✗ %s\n' "$*" >&2; exit 1; }

NODE_LINE="v24"
SERVER="${1:-}"
CODE="${2:-}"
[ -n "$SERVER" ] || die "Falta la dirección de tu Inerwork. Copia el comando completo de Settings > Servers."
case "$SERVER" in https://*|http://*) ;; *) SERVER="https://$SERVER" ;; esac
SERVER="${SERVER%/}"
shift; [ $# -eq 0 ] || shift

# A terminal to answer from, when this script itself arrives on stdin.
if [ -t 0 ] || ! { : < /dev/tty; } 2>/dev/null; then TTY=/dev/stdin; else TTY=/dev/tty; fi

start() {
  # shellcheck disable=SC2094
  "$@" < "$TTY"
}

ARGS=(start "$SERVER")
[ -z "$CODE" ] || ARGS+=(--code "$CODE")
ARGS+=("$@")

# An image that already carries the host: only link it.
if [ "${INERWORK_HOST_MANAGED:-}" = 1 ] && command -v inerwork-host >/dev/null 2>&1; then
  start inerwork-host "${ARGS[@]}"
  exit
fi

case "$(uname -s)" in Linux) OS=linux ;; Darwin) OS=darwin ;; *) die "Este instalador es para Linux y macOS." ;; esac
case "$(uname -m)" in x86_64|amd64) ARCH=x64 ;; arm64|aarch64) ARCH=arm64 ;; *) die "Procesador no compatible: $(uname -m)" ;; esac
command -v tar >/dev/null || die "Falta tar."

ACCOUNT=""
if [ "$(id -u)" = 0 ]; then
  [ "$OS" = linux ] || die "En una Mac, corre el comando sin sudo."
  command -v systemctl >/dev/null || die "Este servidor no usa systemd. Entra con un usuario normal o usa la imagen de Docker."
  ACCOUNT=inerwork
  id "$ACCOUNT" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$ACCOUNT"
  DIR=/opt/inerwork-host
else
  DIR="${XDG_DATA_HOME:-$HOME/.local/share}/inerwork-host/app"
fi
mkdir -p "$DIR/runtime-lock"

echo "Descargando Inerwork Host de $SERVER ..."
fetch() { curl -fsSL --retry 3 "$1" -o "$2.new" && mv "$2.new" "$2"; }
fetch "$SERVER/host/inerwork-host.mjs" "$DIR/inerwork-host.mjs" || die "No se pudo descargar de $SERVER. Revisa la dirección."
for file in package.json package-lock.json platform-bridge.mjs platform-http.mjs; do
  fetch "$SERVER/host/runtime-lock/$file" "$DIR/runtime-lock/$file" || die "No se pudo descargar $file."
done

has_node() { "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1; }
NODE="$DIR/node/bin/node"
if ! has_node "$NODE"; then
  found="$(command -v node || true)"
  # Under a dedicated account, a Node in root's home (nvm) is out of reach.
  if [ -z "$ACCOUNT" ] && [ -n "$found" ] && command -v npm >/dev/null && has_node "$found"; then
    NODE="$found"
  else
    echo "Descargando Node ..."
    work="$(mktemp -d)"
    trap 'rm -rf "$work"' EXIT
    base="https://nodejs.org/dist/latest-$NODE_LINE.x"
    curl -fsSL --retry 3 "$base/SHASUMS256.txt" -o "$work/sums"
    line="$(grep -E " node-v[0-9.]+-$OS-$ARCH\.tar\.gz\$" "$work/sums")" || die "No hay Node para $OS $ARCH."
    file="${line##* }"
    curl -fsSL --retry 3 "$base/$file" -o "$work/$file"
    if command -v sha256sum >/dev/null; then sum="$(sha256sum "$work/$file")"; else sum="$(shasum -a 256 "$work/$file")"; fi
    [ "${sum%% *}" = "${line%% *}" ] || die "La descarga de Node no coincide con su firma. Inténtalo otra vez."
    rm -rf "${DIR:?}/node.new"
    mkdir -p "$DIR/node.new"
    tar -xzf "$work/$file" -C "$DIR/node.new" --strip-components 1
    rm -rf "${DIR:?}/node"
    mv "$DIR/node.new" "$DIR/node"
  fi
fi

launcher() {
  printf '#!/bin/sh\nexport PATH="%s:$PATH"\nexec "%s" "%s" "$@"\n' "$(dirname "$NODE")" "$NODE" "$DIR/inerwork-host.mjs" > "$1"
  chmod 755 "$1"
}

if [ -n "$ACCOUNT" ]; then
  launcher "$DIR/run"
  # Typed by root, `inerwork-host` still acts as the account the agents use.
  cat > /usr/local/bin/inerwork-host <<LAUNCH
#!/bin/sh
if [ "\$(id -u)" = 0 ]; then
  cd / && exec runuser -u $ACCOUNT -- env HOME="$(getent passwd "$ACCOUNT" | cut -d: -f6)" "$DIR/run" "\$@"
fi
exec "$DIR/run" "\$@"
LAUNCH
  chmod 755 /usr/local/bin/inerwork-host
  start /usr/local/bin/inerwork-host "${ARGS[@]}" --no-service
  "$DIR/run" service install --user "$ACCOUNT"
else
  mkdir -p "$HOME/.local/bin"
  launcher "$HOME/.local/bin/inerwork-host"
  start "$HOME/.local/bin/inerwork-host" "${ARGS[@]}"
fi

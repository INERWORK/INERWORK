#!/usr/bin/env bash
#
# Install Inerwork on a customer's own, otherwise empty, server.
#
#   git clone --branch inerwork/main https://github.com/INERWORK/INERWORK.git /opt/inerwork
#   cd /opt/inerwork && bash scripts/inerwork-vps-install.sh
#
#   --imagenes PREFIJO   pull published images (PREFIJO-backend, PREFIJO-frontend)
#                        at --version instead of building this tree
#   --solo-configurar    write backend/.env and stop: touches no container
#   --reanudar           use the backend/.env a previous run wrote
#   --yes                skip the final confirmation
#
# The production path of `docs/deploy.md` as one command: `server-init.sh` writes
# `backend/.env`, then the repository's own compose files run the stack behind the
# Traefik it ships. `docs/inerwork/vincular-vps.md` is the specification.
#
# The owner's account is created *before* the proxy opens the ports. The first
# account a deployment registers administers it (`UserService.register`), and a new
# certificate is in the public transparency logs within minutes, so a sign-up page
# left open for the owner is open for whoever arrives first.
#
# It installs nothing on the host, needs no provider key and never replaces a
# `backend/.env`: that file holds the key that opens every stored credential.
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE="backend/.env"
BUILD=1
IMAGE_PREFIX="inerwork-local/agenticos"
VERSION="local"
CONFIGURE_ONLY=0
RESUME=0
ASSUME_YES=0

die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
say() { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*" >&2; }
usage() { sed -n '3,12p' "$0" | sed 's/^# \{0,1\}//'; }

need_value() { [ -n "${2:-}" ] || die "$1 necesita un valor"; }

parse_args() {
  local version_given=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --imagenes) need_value "$1" "${2:-}"; BUILD=0; IMAGE_PREFIX="$2"; shift ;;
      --version) need_value "$1" "${2:-}"; VERSION="$2"; version_given=1; shift ;;
      --solo-configurar) CONFIGURE_ONLY=1 ;;
      --reanudar) RESUME=1 ;;
      --yes|-y) ASSUME_YES=1 ;;
      -h|--help) usage; exit 0 ;;
      *) die "opción desconocida: $1 (usa --help)" ;;
    esac
    shift
  done
  # A moving tag would put a different release on the server at every restart.
  if [ "$BUILD" = 0 ] && [ "$version_given" = 0 ]; then
    die "con --imagenes indica también --version, por ejemplo --version sha-abc1234"
  fi
  if [ "$BUILD" = 1 ] && [ "$version_given" = 1 ]; then
    die "--version solo se usa con --imagenes; sin ella se construye este código"
  fi
  [[ "$IMAGE_PREFIX" =~ ^[a-z0-9][a-z0-9._/-]+$ ]] || die "prefijo de imágenes no válido: $IMAGE_PREFIX"
  [[ "$VERSION" =~ ^[A-Za-z0-9_][A-Za-z0-9._-]*$ ]] || die "versión no válida: $VERSION"
}

# ask <variable> <question> <pattern>; repeats until the answer matches.
ask() {
  local _name="$1" _prompt="$2" _pattern="$3" _reply
  while :; do
    read -rp "  $_prompt: " _reply || die "no hay más respuestas en la entrada"
    [[ "$_reply" =~ $_pattern ]] && break
    echo "    No parece válido, inténtalo de nuevo." >&2
  done
  printf -v "$_name" '%s' "$_reply"
}

HOSTNAME_RE='^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$'
EMAIL_RE='^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'

check_tools() {
  local tool
  for tool in docker openssl python3 curl; do
    command -v "$tool" >/dev/null || die "falta $tool en este servidor"
  done
  docker compose version >/dev/null 2>&1 || die "falta el complemento Docker Compose"
}

# Connecting needs no privilege; binding 80 to test it would.
port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

check_host() {
  local memory_kb port
  docker info >/dev/null 2>&1 || die "Docker no responde, o tu usuario no puede usarlo"
  memory_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
  [ "$memory_kb" -ge 7500000 ] || warn "este servidor tiene menos de 8 GB de memoria; puede quedarse corto"
  # A resumed run may find its own proxy there.
  if [ "$RESUME" = 0 ]; then
    for port in 80 443 3000 8000; do
      if port_in_use "$port"; then
        die "el puerto $port ya está ocupado. Este instalador es para un servidor vacío; con un proxy propio sigue docs/deploy.md"
      fi
    done
  fi
}

check_dns() {
  local host
  for host in "$@"; do
    getent ahosts "$host" >/dev/null \
      || die "$host todavía no resuelve. Crea su registro DNS hacia este servidor y vuelve a intentarlo"
  done
}

# Set NAME=VALUE pairs in the env file, replacing the live line of each name.
# Values travel as arguments of python, never through sed; none is a secret.
# Written beside the original and renamed over it, so an interrupted run never
# leaves half of the file that holds the vault key.
set_env() {
  python3 - "$ENV_FILE" "$@" <<'PY'
import os
import sys

target, pairs = sys.argv[1], dict(item.split("=", 1) for item in sys.argv[2:])
with open(target) as handle:
    lines = handle.read().splitlines()
kept = [line for line in lines if line.split("=", 1)[0] not in pairs]
kept += ["", "# Set by scripts/inerwork-vps-install.sh."]
kept += [f"{name}={value}" for name, value in pairs.items()]
partial = f"{target}.partial"
fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w") as handle:
    handle.write("\n".join(kept) + "\n")
os.replace(partial, target)
PY
}

get_env() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1; }

configure() {
  say "Direcciones"
  echo "  Hacen falta dos nombres que ya apunten a este servidor."
  ask SITE_DOMAIN "Nombre para entrar (ej. ia.miempresa.com)" "$HOSTNAME_RE"
  ask API_DOMAIN "Nombre para la API (ej. api-ia.miempresa.com)" "$HOSTNAME_RE"
  [ "$SITE_DOMAIN" != "$API_DOMAIN" ] || die "los dos nombres deben ser distintos"
  ask OWNER_EMAIL "Tu correo: será el administrador y recibe avisos del certificado" "$EMAIL_RE"
  [ "$CONFIGURE_ONLY" = 1 ] || check_dns "$SITE_DOMAIN" "$API_DOMAIN"

  # The order `server-init.sh` asks in: site, API, ACME address, proxy, workers.
  printf '%s\n' "$SITE_DOMAIN" "$API_DOMAIN" "$OWNER_EMAIL" traefik 2 \
    | bash scripts/server-init.sh >/dev/null

  # Subscription sign-ins and the native runtimes stay off: an operator who offers
  # them to other people answers for each provider's terms (docs/licenses.md).
  # Diagnostics would otherwise report to the upstream project's collector.
  set_env \
    PROJECT_NAME=Inerwork \
    "EMAIL_FROM_NAME=Inerwork" \
    "EMAIL_FROM=noreply@$SITE_DOMAIN" \
    SMTP_HOST= \
    "AGENTICOS_IMAGE_PREFIX=$IMAGE_PREFIX" \
    "AGENTICOS_VERSION=$VERSION" \
    AGENTICOS_SOURCE_REPOSITORY=INERWORK/INERWORK \
    DIAGNOSTICS_ENABLED=false \
    SUBSCRIPTION_GATEWAY_TOKEN= \
    CLAUDE_NATIVE_CONVERSATION_ENABLED=false \
    CODEX_NATIVE_CONVERSATION_ENABLED=false
  echo "  Claves generadas aquí y guardadas en $ENV_FILE, legible solo por ti."
}

load_configuration() {
  [ -f "$ENV_FILE" ] || die "no hay $ENV_FILE que reanudar"
  SITE_DOMAIN=$(get_env SITE_DOMAIN)
  API_DOMAIN=$(get_env API_DOMAIN)
  OWNER_EMAIL=$(get_env ACME_EMAIL)
  IMAGE_PREFIX=$(get_env AGENTICOS_IMAGE_PREFIX)
  VERSION=$(get_env AGENTICOS_VERSION)
  if [ -z "$SITE_DOMAIN" ] || [ -z "$API_DOMAIN" ] || [ -z "$OWNER_EMAIL" ]; then
    die "$ENV_FILE no lo escribió este instalador; sigue docs/deploy.md"
  fi
  if [ "$IMAGE_PREFIX" = "inerwork-local/agenticos" ]; then BUILD=1; else BUILD=0; fi
}

ask_password() {
  local again
  say "Contraseña del administrador ($OWNER_EMAIL)"
  while :; do
    IFS= read -rsp "  Contraseña (mínimo 12 caracteres): " OWNER_PASSWORD; echo
    if [ "${#OWNER_PASSWORD}" -lt 12 ]; then echo "    Muy corta." >&2; continue; fi
    IFS= read -rsp "  Repítela: " again; echo
    [ "$OWNER_PASSWORD" = "$again" ] && break
    echo "    No coinciden." >&2
  done
  read -rp "  Nombre de tu empresa: " ORG_NAME
  ORG_NAME=${ORG_NAME:-Mi empresa}
}

# The same files and project names as `make prod PROXY=traefik`, so the
# repository's own targets and guides keep working on this server afterwards.
backend() {
  docker compose --env-file "$ENV_FILE" \
    -f docker-compose-prod.yml -f docker-compose-prod.traefik.yml "$@"
}
console() {
  docker compose -p agenticos-frontend --env-file "$ENV_FILE" \
    -f docker-compose-prod.frontend.yml -f docker-compose-prod.frontend.traefik.yml "$@"
}
proxy() { docker compose -p inerwork-proxy --env-file "$ENV_FILE" -f docker-compose-traefik.yml "$@"; }

prepare_images() {
  if [ "$BUILD" = 1 ]; then
    say "Construyendo Inerwork desde este código (puede tardar bastante)"
    docker build -f backend/Dockerfile -t "$IMAGE_PREFIX-backend:$VERSION" .
    docker build -f frontend/Dockerfile -t "$IMAGE_PREFIX-frontend:$VERSION" frontend
  else
    say "Descargando Inerwork $VERSION"
    docker pull "$IMAGE_PREFIX-backend:$VERSION"
    docker pull "$IMAGE_PREFIX-frontend:$VERSION"
  fi
}

# wait_healthy <backend|console> <service>
wait_healthy() {
  local stack="$1" service="$2" id state="" _
  for _ in $(seq 1 120); do
    id=$("$stack" ps -a -q "$service")
    if [ -n "$id" ]; then
      state=$(docker inspect -f '{{.State.Health.Status}}' "$id")
      [ "$state" = healthy ] && return 0
    fi
    sleep 5
  done
  "$stack" logs --tail 40 "$service" >&2
  die "$service no quedó listo (estado: ${state:-sin iniciar}). Corrige la causa y ejecuta: bash scripts/inerwork-vps-install.sh --reanudar"
}

# The password reaches the container on stdin rather than in a `docker` command
# line. `bootstrap` takes it as an argument, so it is visible in the container's
# own process list for the seconds that command runs, as in `quickstart.sh`.
create_owner() {
  printf '%s' "$OWNER_PASSWORD" | backend exec -T app sh -c '
    password=$(cat)
    exec agenticos cmd bootstrap --email "$1" --password "$password" --org "$2"
  ' sh "$OWNER_EMAIL" "$ORG_NAME"
}

start_stack() {
  local network
  network=$(get_env TRAEFIK_NETWORK)
  network=${network:-traefik_webgateway}
  docker network inspect "$network" >/dev/null 2>&1 || docker network create "$network" >/dev/null

  say "Iniciando la base de datos, la API y el trabajador"
  if ! backend up -d; then
    backend logs --tail 40 migrate >&2
    die "no se pudo iniciar. Corrige la causa y ejecuta: bash scripts/inerwork-vps-install.sh --reanudar"
  fi
  wait_healthy backend app
  wait_healthy backend worker

  say "Creando tu cuenta de administrador"
  create_owner

  say "Iniciando la consola y abriendo el acceso con HTTPS"
  console up -d
  wait_healthy console frontend
  proxy up -d
}

check_https() {
  local _
  say "Esperando el certificado"
  for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null --max-time 10 "https://$API_DOMAIN/api/v1/health" 2>/dev/null \
      && curl -fsS -o /dev/null --max-time 10 "https://$SITE_DOMAIN" 2>/dev/null; then
      return 0
    fi
    sleep 10
  done
  warn "aún no hay respuesta por HTTPS. Revisa el DNS y que los puertos 80 y 443 estén abiertos; Traefik lo seguirá intentando."
}

summary() {
  cat <<EOF_SUMMARY

Listo. Tu Inerwork está en:

  https://$SITE_DOMAIN
  Usuario: $OWNER_EMAIL

Ahora:
  1. Entra y limita el registro: Administration > Deployment > Who may register,
     "Invite only".
  2. Agrega la clave de tu proveedor de modelos en "Vault".
  3. Vincula tu teléfono: Settings > Mobile app > "Show a code", y escanéalo con la app.
  4. Guarda una copia de $PWD/$ENV_FILE fuera de este servidor. Sin ese archivo,
     un respaldo de la base de datos no puede abrir las credenciales guardadas.

Falta configurar el correo (SMTP) y los respaldos: docs/deploy.md.
EOF_SUMMARY
}

main() {
  parse_args "$@"
  check_tools
  if [ "$RESUME" = 1 ]; then
    load_configuration
  elif [ -e "$ENV_FILE" ]; then
    die "$ENV_FILE ya existe y no se va a reemplazar. Para continuar una instalación usa --reanudar"
  fi
  [ "$CONFIGURE_ONLY" = 1 ] || check_host
  [ "$RESUME" = 1 ] || configure
  if [ "$CONFIGURE_ONLY" = 1 ]; then
    say "Configuración escrita. Para instalar: bash scripts/inerwork-vps-install.sh --reanudar"
    return 0
  fi

  ask_password
  if [ "$ASSUME_YES" = 0 ]; then
    local reply
    read -rp "  ¿Instalar Inerwork en este servidor? (s/n): " reply
    [[ "$reply" =~ ^[sS]$ ]] || die "cancelado; tu configuración quedó guardada, continúa con --reanudar"
  fi
  prepare_images
  start_stack
  check_https
  summary
}

main "$@"

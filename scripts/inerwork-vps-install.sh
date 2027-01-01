#!/usr/bin/env bash
#
# Install Inerwork on a customer's own, otherwise empty, server.
#
#   git clone --branch inerwork/main https://github.com/INERWORK/INERWORK.git /opt/inerwork
#   cd /opt/inerwork && bash scripts/inerwork-vps-install.sh
#
#   --imagenes PREFIJO   pull published images (PREFIJO-backend, PREFIJO-frontend)
#                        at --version instead of building this tree
#   --licencia-url URL   install with a licence: asks for its key and takes the
#                        images and the version from the billing service
#   --actualizar         on a server with a licence: back the database up and move
#                        to the version the billing service names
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
# The licence key is read from a hidden prompt or from INERWORK_LICENSE_KEY. It is
# never an argument: every process on the host can read those.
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
UPDATE=0
LICENSE_SETTLED=0
ASSUME_YES=0
LICENSE_URL=""
REGISTRY=""
BACKUP_DIR="respaldos"

# Out of the environment before anything else starts, so no child inherits it.
LICENSE_KEY="${INERWORK_LICENSE_KEY:-}"
export -n LICENSE_KEY
unset INERWORK_LICENSE_KEY

die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
say() { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*" >&2; }
usage() { sed -n '3,16p' "$0" | sed 's/^# \{0,1\}//'; }

need_value() { [ -n "${2:-}" ] || die "$1 necesita un valor"; }

LICENSE_KEY_RE='^inw_lic_[A-Za-z0-9_-]{43}$'
UUID_RE='^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
# What the application accepts: https, or http on this same machine.
LICENSE_URL_RE='^(https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?|http://(localhost|127\.0\.0\.1))(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?$'

parse_args() {
  local version_given=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --imagenes) need_value "$1" "${2:-}"; BUILD=0; IMAGE_PREFIX="$2"; shift ;;
      --version) need_value "$1" "${2:-}"; VERSION="$2"; version_given=1; shift ;;
      --licencia-url) need_value "$1" "${2:-}"; LICENSE_URL="${2%/}"; shift ;;
      --actualizar) UPDATE=1 ;;
      --solo-configurar) CONFIGURE_ONLY=1 ;;
      --reanudar) RESUME=1 ;;
      --yes|-y) ASSUME_YES=1 ;;
      -h|--help) usage; exit 0 ;;
      *) die "opción desconocida: $1 (usa --help)" ;;
    esac
    shift
  done
  if [ "$UPDATE" = 1 ]; then
    if [ "$RESUME$CONFIGURE_ONLY$version_given" != 000 ] || [ "$BUILD" = 0 ] || [ -n "$LICENSE_URL" ]; then
      die "--actualizar se usa sola o con --yes: la licencia y la versión salen de $ENV_FILE y del servicio de cobro"
    fi
  fi
  if [ -n "$LICENSE_URL" ]; then
    if [ "$BUILD" = 0 ] || [ "$version_given" = 1 ]; then
      die "con --licencia-url no indiques --imagenes ni --version: las entrega la licencia"
    fi
    [[ "$LICENSE_URL" =~ $LICENSE_URL_RE ]] || die "dirección de licencia no válida: debe empezar con https:// y no llevar usuario, ? ni #"
  fi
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
  local tool tools=(docker openssl python3 curl)
  if [ "$UPDATE" = 1 ] || [ -n "$LICENSE_URL" ]; then tools+=(git); fi
  for tool in "${tools[@]}"; do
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
# The pairs travel on standard input, never through sed or an argument: one of
# them is the licence key.
# Written beside the original and renamed over it, so an interrupted run never
# leaves half of the file that holds the vault key.
set_env() {
  printf '%s\0' "$@" | python3 -c '
import os
import sys

target = sys.argv[1]
pairs = dict(item.split("=", 1) for item in sys.stdin.read().split("\0")[:-1])
with open(target) as handle:
    lines = handle.read().splitlines()
kept = [line for line in lines if line.split("=", 1)[0] not in pairs]
mark = "# Set by scripts/inerwork-vps-install.sh."
if mark not in kept:
    kept += ["", mark]
kept += [f"{name}={value}" for name, value in pairs.items()]
partial = f"{target}.partial"
fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w") as handle:
    handle.write("\n".join(kept) + "\n")
os.replace(partial, target)
' "$ENV_FILE"
}

# Quotes around a value are not part of it, as compose reads the file.
get_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

read_license_key() {
  if [ -n "$LICENSE_KEY" ]; then
    [[ "$LICENSE_KEY" =~ $LICENSE_KEY_RE ]] || die "la clave de licencia no tiene el formato esperado (inw_lic_ y 43 caracteres)"
    return 0
  fi
  say "Licencia"
  while :; do
    IFS= read -rsp "  Clave de licencia (no se muestra al escribir): " LICENSE_KEY || { echo; die "no hay más respuestas en la entrada"; }
    echo
    [[ "$LICENSE_KEY" =~ $LICENSE_KEY_RE ]] && break
    echo "    Debe ser inw_lic_ y 43 caracteres. Inténtalo de nuevo." >&2
  done
}

# What a refusal leaves behind, said with every one of them.
license_refused() {
  if [ "$UPDATE" = 1 ]; then
    die "$1
  No cambié nada: la versión $VERSION que tienes instalada sigue funcionando."
  fi
  die "$1
  Tu configuración quedó guardada. Cuando esté resuelto ejecuta: bash scripts/inerwork-vps-install.sh --reanudar"
}

# Ask the billing service what this licence installs. Sets OFFER_* and REGISTRY.
# The key reaches curl as configuration on standard input. `-q` ignores a
# `.curlrc` that could turn on tracing, and redirects are not followed.
query_license() {
  local answer status body detail fields scheme="=https"
  [[ "$LICENSE_URL" == http://* ]] && scheme="=http"
  answer=$(printf 'header = "Authorization: Bearer %s"\n' "$LICENSE_KEY" \
    | curl -q --config - -sS --proto "$scheme" --connect-timeout 10 --max-time 30 \
      --max-filesize 65536 -H 'Accept: application/json' -w '\n%{http_code}' \
      "$LICENSE_URL/v1/licencias/instalacion?installation_id=$INSTALLATION_ID") \
    || license_refused "no se pudo consultar la licencia en $LICENSE_URL; revisa la conexión e inténtalo de nuevo"
  status=${answer##*$'\n'}
  body=${answer%$'\n'*}

  case "$status" in
    200) ;;
    401|402|409)
      # Somebody else's text on this terminal: one printable line, no escapes.
      detail=$(printf '%s' "$body" | python3 -c '
import json
import sys

try:
    detail = json.load(sys.stdin)["detail"]
except (ValueError, KeyError, TypeError):
    detail = ""
if isinstance(detail, str):
    print("".join(c if c.isprintable() else " " for c in detail)[:300].strip())
')
      case "$status" in
        401) detail=${detail:-La clave de licencia no existe.} ;;
        402) detail=${detail:-La licencia está pausada o cancelada.} ;;
        409) detail=${detail:-La licencia ya se usa en otra instalación.} ;;
      esac
      license_refused "$detail"
      ;;
    *) license_refused "el servicio de licencias respondió con el error $status; inténtalo más tarde" ;;
  esac

  # Every field ends up in the env file, a docker command or a git command.
  fields=$(printf '%s' "$body" | python3 -c '
import json
import re
import sys

LABEL = "[a-z0-9]([a-z0-9-]*[a-z0-9])?"
HOST = rf"{LABEL}(\.{LABEL})+(:[0-9]{{1,5}})?"
PART = "[a-z0-9]+([._-]+[a-z0-9]+)*"


def text(name, pattern):
    value = answer.get(name)
    if not isinstance(value, str) or len(value) > 200 or not re.fullmatch(pattern, value):
        sys.exit(f"  Campo no válido en la respuesta: {name}")
    return value


try:
    answer = json.load(sys.stdin)
except ValueError:
    sys.exit("  La respuesta no es JSON.")
if not isinstance(answer, dict):
    sys.exit("  La respuesta no es un objeto.")
status = text("status", "active|past_due")
public_key = text("public_key", "[A-Za-z0-9_-]{43}")
registry = text("registry", HOST)
prefix = text("image_prefix", rf"{re.escape(registry)}(/{PART})+")
seats = answer.get("seats")
if type(seats) is not int or not 1 <= seats <= 1_000_000:
    sys.exit("  Campo no válido en la respuesta: seats")
# Only a tag that never moves: `latest` would change under the server.
version = ""
if answer.get("version") is not None:
    version = text("version", r"sha-[0-9a-f]{7,40}|[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}")
# The one that may be empty is not last: `$(...)` drops trailing newlines.
print(status, version, seats, public_key, registry, prefix, sep="\n")
') || license_refused "el servicio de licencias dio una respuesta que no se puede usar; avisa a Inerwork"
  { read -r status; read -r OFFER_VERSION; read -r OFFER_SEATS; read -r OFFER_PUBLIC_KEY; read -r REGISTRY; read -r OFFER_PREFIX; } <<< "$fields"
  [ -n "$OFFER_VERSION" ] || license_refused "Inerwork todavía no publica una versión para instalar con tu licencia; avísales e inténtalo más tarde"
  echo "  Licencia vigente: $OFFER_SEATS asientos, versión $OFFER_VERSION."
  [ "$status" = active ] || warn "tu licencia tiene un pago atrasado; si se suspende, no podrás descargar versiones nuevas"
}

# The key and the version are written together: a file with a key is a file whose
# version is settled, and --reanudar never moves it.
accept_license() {
  say "Comprobando la licencia"
  query_license
  IMAGE_PREFIX="$OFFER_PREFIX"
  VERSION="$OFFER_VERSION"
  BUILD=0
  set_env \
    "AGENTICOS_IMAGE_PREFIX=$IMAGE_PREFIX" \
    "AGENTICOS_VERSION=$VERSION" \
    "INERWORK_LICENSE_KEY=$LICENSE_KEY" \
    "INERWORK_LICENSE_URL=$LICENSE_URL" \
    "INERWORK_LICENSE_PUBLIC_KEY=$OFFER_PUBLIC_KEY"
}

# commit_of <version>: the commit a version was built from, if this clone has it.
commit_of() {
  local ref commit
  case "$1" in
    sha-*) ref="${1#sha-}" ;;
    *) ref="refs/tags/v$1" ;;
  esac
  commit=$(git rev-parse --quiet --verify "$ref^{commit}" 2>/dev/null) || return 1
  # A branch may carry a name that reads like a commit.
  [[ "$1" != sha-* || "$commit" == "$ref"* ]] || return 1
  printf '%s' "$commit"
}

# The compose files pin the images they run beside, so they and the backend image
# come from one commit (docker-compose-prod.yml). This finds that commit and
# refuses while nothing has changed yet; `use_target_commit` moves to it.
find_target_commit() {
  local version="$1" changed
  HEAD_COMMIT=$(git rev-parse --verify HEAD) \
    || license_refused "esta carpeta no es una copia de git que se pueda usar; instala con git clone, como dice docs/inerwork/vincular-vps.md"
  if ! commit_of "$version" >/dev/null; then
    GIT_TERMINAL_PROMPT=0 git fetch --quiet --tags origin </dev/null \
      || license_refused "no se pudo descargar el código de la versión $version"
  fi
  TARGET_COMMIT=$(commit_of "$version") \
    || license_refused "el código de la versión $version no está en el repositorio; avisa a Inerwork"
  [ "$TARGET_COMMIT" != "$HEAD_COMMIT" ] || return 0
  changed=$(git status --porcelain --untracked-files=no)
  [ -z "$changed" ] || license_refused "hay archivos de Inerwork cambiados a mano y la versión $version trae los suyos. Guárdalos con git stash y vuelve a intentarlo:
$changed"
}

use_target_commit() {
  [ "$TARGET_COMMIT" != "$HEAD_COMMIT" ] || return 0
  git checkout --quiet --detach "$TARGET_COMMIT" \
    || license_refused "no se pudo pasar al código de la versión $1"
}

configure() {
  say "Direcciones"
  echo "  Hacen falta dos nombres que ya apunten a este servidor."
  ask SITE_DOMAIN "Nombre para entrar (ej. ia.miempresa.com)" "$HOSTNAME_RE"
  ask API_DOMAIN "Nombre para la API (ej. api-ia.miempresa.com)" "$HOSTNAME_RE"
  [ "$SITE_DOMAIN" != "$API_DOMAIN" ] || die "los dos nombres deben ser distintos"
  ask OWNER_EMAIL "Tu correo: será el administrador y recibe avisos del certificado" "$EMAIL_RE"
  [ "$CONFIGURE_ONLY" = 1 ] || check_dns "$SITE_DOMAIN" "$API_DOMAIN"

  # Before the billing service hears of it: a licence belongs to the first
  # installation that uses it, and a second id would be refused.
  local license=()
  if [ -n "$LICENSE_URL" ]; then
    INSTALLATION_ID=$(python3 -c 'import uuid; print(uuid.uuid4())')
    license=("INERWORK_INSTALLATION_ID=$INSTALLATION_ID" "INERWORK_LICENSE_URL=$LICENSE_URL")
  fi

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
    CODEX_NATIVE_CONVERSATION_ENABLED=false \
    "${license[@]}"
  echo "  Claves generadas aquí y guardadas en $ENV_FILE, legible solo por ti."
}

load_configuration() {
  local saved_key
  [ -f "$ENV_FILE" ] || die "no hay $ENV_FILE: Inerwork no está instalado en esta carpeta"
  SITE_DOMAIN=$(get_env SITE_DOMAIN)
  API_DOMAIN=$(get_env API_DOMAIN)
  OWNER_EMAIL=$(get_env ACME_EMAIL)
  IMAGE_PREFIX=$(get_env AGENTICOS_IMAGE_PREFIX)
  VERSION=$(get_env AGENTICOS_VERSION)
  if [ -z "$SITE_DOMAIN" ] || [ -z "$API_DOMAIN" ] || [ -z "$OWNER_EMAIL" ]; then
    die "$ENV_FILE no lo escribió este instalador; sigue docs/deploy.md"
  fi
  if [ "$IMAGE_PREFIX" = "inerwork-local/agenticos" ]; then BUILD=1; else BUILD=0; fi

  INSTALLATION_ID=$(get_env INERWORK_INSTALLATION_ID)
  saved_key=$(get_env INERWORK_LICENSE_KEY)
  if [ -n "$LICENSE_URL" ] && { [ -n "$saved_key" ] || [ -z "$INSTALLATION_ID" ]; }; then
    die "--licencia-url es para empezar una instalación; para cambiar la licencia de esta sigue docs/inerwork/licencia.md"
  fi
  LICENSE_URL=${LICENSE_URL:-$(get_env INERWORK_LICENSE_URL)}
  LICENSE_URL=${LICENSE_URL%/}
  LICENSE_KEY=${saved_key:-$LICENSE_KEY}
  LICENSE_SETTLED=0
  [ -z "$saved_key" ] || LICENSE_SETTLED=1
  [ -n "$LICENSE_URL" ] || return 0
  [[ "$LICENSE_URL" =~ $LICENSE_URL_RE ]] || die "INERWORK_LICENSE_URL no es válida en $ENV_FILE"
  [[ "$INSTALLATION_ID" =~ $UUID_RE ]] || die "INERWORK_INSTALLATION_ID no es válido en $ENV_FILE"
  if [ "$LICENSE_SETTLED" = 1 ] && ! [[ "$LICENSE_KEY" =~ $LICENSE_KEY_RE ]]; then
    die "INERWORK_LICENSE_KEY no es válida en $ENV_FILE"
  fi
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

images_present() {
  docker image inspect "$IMAGE_PREFIX-backend:$VERSION" "$IMAGE_PREFIX-frontend:$VERSION" >/dev/null 2>&1
}

# pull_licensed <prefix> <version>. Signed in only while it pulls: docker keeps a
# password readable in the user's own configuration until the logout.
pull_licensed() {
  local failed=0 output
  trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT
  if ! output=$(printf '%s' "$LICENSE_KEY" | docker login "$REGISTRY" -u licencia --password-stdin 2>&1); then
    printf '%s\n' "$output" >&2
    return 1
  fi
  if ! docker pull "$1-backend:$2" || ! docker pull "$1-frontend:$2"; then failed=1; fi
  docker logout "$REGISTRY" >/dev/null 2>&1 || true
  trap - EXIT
  return "$failed"
}

prepare_images() {
  if [ "$BUILD" = 1 ]; then
    say "Construyendo Inerwork desde este código (puede tardar bastante)"
    docker build -f backend/Dockerfile -t "$IMAGE_PREFIX-backend:$VERSION" .
    docker build -f frontend/Dockerfile -t "$IMAGE_PREFIX-frontend:$VERSION" frontend
  elif [ -n "$LICENSE_URL" ]; then
    find_target_commit "$VERSION"
    if images_present; then
      # Nothing to ask the billing service for, so a lapsed licence does not stop
      # somebody from starting what this server already has.
      say "Inerwork $VERSION ya está descargado en este servidor"
    else
      say "Descargando Inerwork $VERSION"
      # A resumed run learns here why the registry would refuse it.
      [ -n "$REGISTRY" ] || query_license
      # The key is for the licence's own registry, never for another one.
      [[ "$IMAGE_PREFIX" == "$REGISTRY"/* ]] \
        || die "AGENTICOS_IMAGE_PREFIX en $ENV_FILE no es del registro de tu licencia ($REGISTRY); usa --actualizar o corrígelo"
      pull_licensed "$IMAGE_PREFIX" "$VERSION" || license_refused "no se pudo descargar Inerwork $VERSION"
    fi
    use_target_commit "$VERSION"
  else
    say "Descargando Inerwork $VERSION"
    docker pull "$IMAGE_PREFIX-backend:$VERSION"
    docker pull "$IMAGE_PREFIX-frontend:$VERSION"
  fi
}

start_failed() {
  if [ "$UPDATE" = 1 ]; then
    how_to_go_back
    printf '\nPara volver a intentar el inicio de %s después de corregir la causa:\n\n' "$VERSION"
    start_commands
    die "$1"
  fi
  die "$1. Corrige la causa y ejecuta: bash scripts/inerwork-vps-install.sh --reanudar"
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
  start_failed "$service no quedó listo (estado: ${state:-sin iniciar})"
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

start_backend() {
  local network
  network=$(get_env TRAEFIK_NETWORK)
  network=${network:-traefik_webgateway}
  docker network inspect "$network" >/dev/null 2>&1 || docker network create "$network" >/dev/null

  say "Iniciando la base de datos, la API y el trabajador"
  if ! backend up -d; then
    backend logs --tail 40 migrate >&2
    start_failed "no se pudo iniciar"
  fi
  wait_healthy backend app
  wait_healthy backend worker
}

start_console() {
  say "Iniciando la consola y abriendo el acceso con HTTPS"
  console up -d || start_failed "la consola no se pudo iniciar"
  wait_healthy console frontend
  proxy up -d "$@" || start_failed "el acceso con HTTPS no se pudo iniciar"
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
  if [ -n "$LICENSE_URL" ]; then
    printf '\nPara pasar a una versión nueva: bash scripts/inerwork-vps-install.sh --actualizar\n'
  fi
}

start_commands() {
  cat <<'EOF_COMMANDS'
  docker compose --env-file backend/.env -f docker-compose-prod.yml -f docker-compose-prod.traefik.yml up -d
  docker compose -p agenticos-frontend --env-file backend/.env -f docker-compose-prod.frontend.yml -f docker-compose-prod.frontend.traefik.yml up -d
EOF_COMMANDS
}

how_to_go_back() {
  cat <<EOF_BACK

Para volver a la versión anterior:

  Versión:  AGENTICOS_VERSION=$PREVIOUS_VERSION
  Imágenes: AGENTICOS_IMAGE_PREFIX=$PREVIOUS_PREFIX
  Código:   $PREVIOUS_COMMIT
  Respaldo: $PWD/$BACKUP_FILE

Los pasos están en docs/inerwork/vincular-vps.md, "Volver a la versión anterior".
Restaurar el respaldo borra lo que se haya guardado después de crearlo.
EOF_BACK
}

# Only what this script starts is known to come back with it. A profile or an
# overlay it does not pass to compose would stay on the old version.
check_updatable() {
  local name extras=""
  [ "$(get_env PROXY)" = traefik ] || extras=" PROXY"
  for name in SANDBOXD_TOKEN SUBSCRIPTION_GATEWAY_TOKEN VISUAL_RENDER_CDP_URL BROWSER_SIGN_IN_CDP_URL UPDATE_STATE_DIR; do
    [ -z "$(get_env "$name")" ] || extras+=" $name"
  done
  [ -z "$extras" ] || die "esta instalación tiene piezas opcionales que --actualizar no maneja ($ENV_FILE:$extras). No cambié nada; pide ayuda a Inerwork o sigue docs/deploy.md"
}

# A dump under its final name is a whole one.
back_up_database() {
  local name
  say "Respaldando la base de datos"
  name="$BACKUP_DIR/inerwork-$(date +%Y%m%d-%H%M%S)-${VERSION//[^A-Za-z0-9._-]/_}.dump"
  mkdir -p -m 700 "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  if ! (
    umask 077
    backend exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' </dev/null >"$name.partial"
  ) || ! [ -s "$name.partial" ]; then
    rm -f "$name.partial"
    license_refused "no se pudo respaldar la base de datos; revisa que esté funcionando y que haya espacio en el disco"
  fi
  mv "$name.partial" "$name"
  BACKUP_FILE="$name"
  echo "  $PWD/$BACKUP_FILE"
}

stack_healthy() {
  local id
  id=$(backend ps -q app) && [ -n "$id" ] \
    && [ "$(docker inspect -f '{{.State.Health.Status}}' "$id")" = healthy ]
}

update_installation() {
  local reply proxy_options=()
  [ "$LICENSE_SETTLED" = 1 ] && [ -n "$LICENSE_URL" ] \
    || die "esta instalación no tiene licencia, y --actualizar la necesita. Sin licencia, actualiza con docs/deploy.md"
  VERSION=${VERSION:-latest}
  check_updatable
  docker info >/dev/null 2>&1 || die "Docker no responde, o tu usuario no puede usarlo"

  say "Buscando una versión nueva"
  query_license
  if [ "$OFFER_VERSION" = "$VERSION" ]; then
    echo "  Ya tienes la versión $VERSION. No cambié nada."
    if ! stack_healthy; then
      warn "la API no está funcionando. Si una actualización quedó a medias, termina de iniciarla con:"
      start_commands
    fi
    return 0
  fi

  echo "  Instalada: $VERSION. Nueva: $OFFER_VERSION."
  find_target_commit "$OFFER_VERSION"
  # Not HEAD when the version says otherwise: somebody may have run `git pull`.
  PREVIOUS_COMMIT=$(commit_of "$VERSION") || PREVIOUS_COMMIT="$HEAD_COMMIT"
  # Migrations only go forward, so an older release would meet a newer database.
  if [ "$TARGET_COMMIT" != "$PREVIOUS_COMMIT" ] && git merge-base --is-ancestor "$TARGET_COMMIT" "$PREVIOUS_COMMIT"; then
    license_refused "la versión $OFFER_VERSION que entrega tu licencia es más antigua que la instalada; avisa a Inerwork"
  fi
  if [ "$ASSUME_YES" = 0 ]; then
    read -rp "  ¿Actualizar ahora? Inerwork dejará de responder unos minutos (s/n): " reply \
      || die "no hay más respuestas en la entrada"
    [[ "$reply" =~ ^[sS]$ ]] || die "cancelado; no cambié nada"
  fi

  back_up_database
  say "Descargando Inerwork $OFFER_VERSION"
  pull_licensed "$OFFER_PREFIX" "$OFFER_VERSION" || license_refused "no se pudo descargar Inerwork $OFFER_VERSION"
  use_target_commit "$OFFER_VERSION"

  PREVIOUS_VERSION="$VERSION"
  PREVIOUS_PREFIX="$IMAGE_PREFIX"
  VERSION="$OFFER_VERSION"
  IMAGE_PREFIX="$OFFER_PREFIX"
  set_env "AGENTICOS_IMAGE_PREFIX=$IMAGE_PREFIX" "AGENTICOS_VERSION=$VERSION"

  # The old code must not write while the migrations run, as in `deploy.sh`.
  say "Deteniendo la versión anterior"
  backend stop app worker || start_failed "no se pudo detener la versión anterior"
  start_backend
  # Mounted as one file, which a checkout replaces: a running proxy keeps the old.
  git diff --quiet "$PREVIOUS_COMMIT" "$TARGET_COMMIT" -- traefik || proxy_options=(--force-recreate)
  start_console "${proxy_options[@]}"

  say "Listo: Inerwork $VERSION está funcionando"
  how_to_go_back
}

main() {
  parse_args "$@"
  check_tools
  if [ "$UPDATE" = 1 ]; then
    load_configuration
    update_installation
    return 0
  fi
  if [ "$RESUME" = 1 ]; then
    load_configuration
  elif [ -e "$ENV_FILE" ]; then
    die "$ENV_FILE ya existe y no se va a reemplazar. Para continuar una instalación usa --reanudar"
  fi
  [ "$CONFIGURE_ONLY" = 1 ] || check_host
  if [ -n "$LICENSE_URL" ] && [ "$LICENSE_SETTLED" = 0 ]; then read_license_key; fi
  [ "$RESUME" = 1 ] || configure
  if [ -n "$LICENSE_URL" ] && [ "$LICENSE_SETTLED" = 0 ]; then accept_license; fi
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
  start_backend
  say "Creando tu cuenta de administrador"
  create_owner
  start_console
  check_https
  summary
}

# One line, so a checkout that replaces this file is never read half way through.
main "$@"; exit

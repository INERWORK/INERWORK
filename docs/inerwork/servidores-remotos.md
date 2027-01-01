# Servidores remotos: Inerwork como Orca

Modelo práctico y estado. Rama `feat/servidor-remoto`, desde `inerwork/main` (`a5fb066`).

## La idea en una línea

Tres piezas, igual que en Orca: **el servidor** guarda todo, **el host** hace el trabajo con el Claude Code o Codex del cliente, y **los clientes** (web, escritorio, celular) solo muestran y mandan instrucciones.

| Pieza | Qué es en Inerwork | Dónde corre | Qué guarda |
|---|---|---|---|
| Servidor | La consola, la API, los bots, los chats, la bóveda | Docker compose (`inerwork-vps-install.sh`) | Cuentas, bots, historial |
| Host | `inerwork-host` (nuevo) o la app de escritorio | El VPS del cliente, su Mac, su PC o un equipo en su sitio | Carpetas compartidas, Claude Code y Codex con la sesión del cliente |
| Clientes | Consola web, app de escritorio, app del celular | Donde esté el cliente | Nada del trabajo |

Un servidor puede tener varios hosts. Cada host aparece en el chat bajo **Work on a server**. Ese es el "añadir más workers después": otro VPS, un Mac, una máquina con GPU, cada uno con `inerwork-host pair`.

## Cómo lo vive el cliente

1. Abre la app de escritorio o del celular. La app pide la dirección de su servidor (ya existe hoy) o, en el escritorio, ofrece crear el servidor en ese mismo equipo (ya existe hoy: "Runs on this computer").
2. Entra con su cuenta.
3. En su VPS (o su Mac), corre el host, inicia sesión él mismo en Claude Code o Codex y lo empareja con un código de un minuto: **Settings > Mobile app > Show a code**.
4. En cualquier chat, desde la web o el celular: **Work on a server > vps-1 · work**, y en "Conversation runtime" elige **Claude Agent** o **Codex**. El chat lo contesta la CLI del cliente, en su VPS, con su suscripción.
5. Si el celular se desconecta, el trabajo sigue en el VPS. Si el VPS pierde la red, los agentes siguen 5 minutos esperando que vuelva.

## Los modos

| Modo | Servidor | Host | Estado |
|---|---|---|---|
| **Tu VPS** (autoinstalable) | `inerwork-vps-install.sh` en el VPS | `host/docker-compose.yml` + `docker-compose.same-server.yml` en el mismo VPS | Primera pieza hecha; falta probar en un VPS real |
| **Tu Mac o Windows como servidor** | App de escritorio, "Runs on this computer" | La propia app de escritorio | Existe, pero solo se alcanza desde ese equipo (loopback). Falta abrirla a la red privada (Tailscale) para el celular |
| **Nube Inerwork** (tú rentas el VPS, es del cliente) | Igual que "Tu VPS", aprovisionado por ti | Igual, con la carpeta compartida por variable `INERWORK_HOST_SHARES` | Falta el script de aprovisionamiento (ver abajo) |
| **Más workers** | El mismo servidor | `inerwork-host pair` en cada máquina extra | Hecho: cada host es un equipo más del cliente |
| **En su sitio** | Docker compose en su servidor | `inerwork-host` o su imagen Docker | Igual que "Tu VPS" |

## Qué aprendí del código de Orca

Repositorio `stablyai/orca`, licencia MIT (Lovecast Inc.). No copié código; tomé las ideas. Si más adelante copiamos archivos, hay que conservar su aviso MIT.

- **Un "runtime" por máquina.** La app de escritorio lo aloja y `orcad` es el mismo runtime sin ventana. Todos los clientes hablan el mismo protocolo por WebSocket. En Inerwork eso ya existe como el "device hub": el equivalente de `orcad` es `inerwork-host`.
- **Emparejamiento con un enlace o código**, un token por dispositivo, revocable, con la regla de no exponerlo a internet y preferir Tailscale. Inerwork ya tenía el código de un minuto y la lista de sesiones para revocar; el host los usa tal cual.
- **Se instala como el usuario, no como root ni en Docker**, porque las CLIs y sus sesiones viven en el home del usuario. Por eso hay dos formas: nativo con `service install` (systemd de usuario o LaunchAgent, como `orca serve service install`) y una imagen Docker con el home en un volumen.
- **"Recetas" de VM**: un script que crea la máquina y devuelve un código de emparejamiento. Es el modelo para la Nube Inerwork.
- **El celular** en Orca se conecta al host directo o por un relay. En Inerwork el celular se conecta al servidor, y el servidor llega al host por el socket saliente del host, así que no hace falta relay.

## Lo que se construyó (primera pieza)

- `host/`: `inerwork-host` en Node 22, sin dependencias. `pair`, `share add|remove|list`, `setup`, `login claude|codex`, `serve [--wait]`, `status`, `service install|uninstall|status`, `unpair`. Atiende `system.info`, `fs.*`, `shell.run` y `agent.*` (Claude Code y Codex por los adaptadores ACP fijados en `desktop/runtime`). Revisa cada operación contra las carpetas compartidas, sin seguir enlaces simbólicos hacia afuera.
- `host/Dockerfile`, `host/docker-compose.yml`, `host/docker-compose.same-server.yml`.
- API: `GET /api/v1/devices/connected` y el campo `host` en lo que anuncia un equipo (nombre, carpetas, agentes).
- Consola: **Work on a server** en la web y el celular, con la elección de Claude Agent o Codex como runtime del chat. 14 idiomas.
- Pruebas: 8 del host, que pasan (incluye emparejar, atender llamadas y revocar contra un servidor de prueba). Las de backend y frontend están escritas pero **no corridas**: necesito instalar las dependencias del proyecto para eso.

## La regla de las suscripciones

El host corre la CLI oficial sin modificar, en una máquina del cliente, con la sesión que el cliente inicia ahí. Inerwork nunca lee, guarda ni reenvía esa sesión. Esto se mantiene en todo el diseño.

Dos cuidados para la Nube Inerwork:

- **Tú no inicias sesión por el cliente.** El cliente corre `inerwork-host login claude` él mismo.
- **"El VPS es del cliente" tiene que ser cierto.** Como proveedor tienes root y podrías leer los archivos de sesión. Lo más limpio es que el VPS esté en la cuenta del cliente con el proveedor, o que tú no guardes acceso. Si es una empresa usando Claude Code para su negocio, conviene que use un plan Team o Enterprise, o llaves de API, según los términos de Anthropic. No es asesoría legal; vale la pena leer los términos vigentes antes de venderlo.

## Pasos para un VPS (Ubuntu 24.04, con Docker)

Servidor e host en el mismo VPS:

```bash
# 1. Servidor (ya existía)
git clone --branch feat/servidor-remoto https://github.com/INERWORK/INERWORK.git /opt/inerwork
cd /opt/inerwork && bash scripts/inerwork-vps-install.sh

# 2. Host
docker compose -f host/docker-compose.yml -f host/docker-compose.same-server.yml up -d --build

# 3. El cliente inicia sesión en sus CLIs, él mismo
docker compose -f host/docker-compose.yml exec -it host inerwork-host login claude
docker compose -f host/docker-compose.yml exec -it host inerwork-host login codex

# 4. Emparejar: el cliente entra a la consola, Settings > Mobile app > Show a code, y en menos de un minuto
docker compose -f host/docker-compose.yml -f host/docker-compose.same-server.yml exec -it host \
  inerwork-host pair https://SU-DOMINIO --api-url http://app:8000 --allow-plain-http
```

Host en otra máquina (Mac, VPS aparte), sin Docker:

```bash
git clone --branch feat/servidor-remoto https://github.com/INERWORK/INERWORK.git ~/inerwork
cd ~/inerwork/host && alias inerwork-host="node $PWD/bin/inerwork-host.mjs"
inerwork-host setup && inerwork-host login claude
inerwork-host share add ~/trabajo --full-access
inerwork-host pair https://SU-DOMINIO
inerwork-host service install
```

Red: la dirección HTTPS pública del servidor funciona. Si el servidor solo es privado, Tailscale con `tailscale serve` da HTTPS dentro de la red privada.

## Lo que falta (en orden)

1. **Correr las pruebas de backend y frontend** y revisar en un VPS real (necesita tu sí para instalar dependencias aquí).
2. **Escritorio**: elegir un servidor además de "This computer" en la app de escritorio. Hoy solo web y celular muestran **Work on a server**.
3. **Botón "Añadir un host"** en la consola que muestre el comando `pair` con el código ya puesto, para no copiar a mano en 60 segundos.
4. **Mac o Windows como servidor para el celular**: que la instancia local escuche en la dirección de Tailscale, no solo en loopback.
5. **Nube Inerwork**: script de aprovisionamiento (cloud-init) que instale servidor y host y deje listo el primer acceso del cliente. Crear VPS cuesta dinero, así que esto espera tu decisión de proveedor.
6. **Carpeta con escritura limitada** (sandbox con bubblewrap en Linux) y **rutinas programadas** en el host.
7. El texto del selector dice "Claude Agent · this computer"; en un servidor debería decir el nombre del servidor.
8. Publicar la imagen `inerwork-host` en GHCR junto con las otras.

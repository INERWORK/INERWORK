# Servidores remotos: Inerwork como Orca

Modelo práctico y estado.

## La idea en una línea

Tres piezas, igual que en Orca: **el servidor** guarda todo, **el host** hace el trabajo con el Claude Code o Codex del cliente, y **los clientes** (web, escritorio, celular) solo muestran y mandan instrucciones.

| Pieza | Qué es en Inerwork | Dónde corre | Qué guarda |
|---|---|---|---|
| Servidor | La consola, la API, los bots, los chats, la bóveda | Docker compose (`inerwork-vps-install.sh`) | Cuentas, bots, historial |
| Host | `inerwork-host` (nuevo) o la app de escritorio | El VPS del cliente, su Mac, su PC o un equipo en su sitio | Carpetas compartidas, Claude Code y Codex con la sesión del cliente |
| Clientes | Consola web, app de escritorio, app del celular | Donde esté el cliente | Nada del trabajo |

Un servidor puede tener varios hosts. Cada host aparece en el chat bajo **Work on a server**. Ese es el "añadir más workers después": otro VPS, un Mac, una máquina con GPU, cada uno con su propio comando de **Add a server**.

## Cómo lo vive el cliente

1. Abre la app de escritorio o del celular. La app pide la dirección de su servidor (ya existe hoy) o, en el escritorio, ofrece crear el servidor en ese mismo equipo (ya existe hoy: "Runs on this computer").
2. Entra con su cuenta.
3. En la consola abre **Settings > Servers > Add a server** y copia el comando. Lo pega en la terminal de su VPS o su Mac. El comando instala lo que falta, enlaza la máquina, crea la carpeta `~/inerwork`, la deja encendida y le pide entrar a su propia cuenta de Claude Code o Codex. El código del comando sirve una vez, durante diez minutos.
4. En cualquier chat, desde la web o el celular: **Work on a server > vps-1 · inerwork**. Si en esa máquina hay una cuenta iniciada, el chat queda listo con **Claude Agent** o **Codex** y lo contesta la CLI del cliente, en su VPS, con su suscripción. No hace falta que la organización tenga un modelo ni una llave de IA.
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
- `host/install.sh` y `host/scripts/bundle.mjs`: lo que la consola sirve en `/host/`. Después de cambiar algo en `host/` o los adaptadores de `desktop/runtime`, corre `node host/scripts/bundle.mjs`; una prueba avisa si se olvidó.
- Consola: **Settings > Servers**, con el comando, la espera hasta que la máquina aparece y el botón para desconectarla.
- El chat en un servidor no depende de un modelo de la organización, conserva la conversación entre mensajes y le da al agente las herramientas de Inerwork de ese chat.
- Pruebas: host, API y consola. El recorrido completo (instalar, enlazar, chatear, crear un archivo) se probó con el Claude Code real contra un servicio de modelo simulado; con una cuenta real lo prueba su dueño.

## La regla de las suscripciones

El host corre la CLI oficial sin modificar, en una máquina del cliente, con la sesión que el cliente inicia ahí. Inerwork nunca lee, guarda ni reenvía esa sesión. Esto se mantiene en todo el diseño.

Dos cuidados para la Nube Inerwork:

- **Tú no inicias sesión por el cliente.** El cliente corre `inerwork-host login claude` él mismo.
- **"El VPS es del cliente" tiene que ser cierto.** Como proveedor tienes root y podrías leer los archivos de sesión. Lo más limpio es que el VPS esté en la cuenta del cliente con el proveedor, o que tú no guardes acceso. Si es una empresa usando Claude Code para su negocio, conviene que use un plan Team o Enterprise, o llaves de API, según los términos de Anthropic. No es asesoría legal; vale la pena leer los términos vigentes antes de venderlo.

## Pasos para un VPS o una Mac

Con un servidor de Inerwork ya funcionando, el host es un comando. La consola lo muestra completo, con el código puesto:

```bash
curl -fsSL https://SU-DOMINIO/host/install.sh | bash -s -- https://SU-DOMINIO CODIGO
```

- En Linux como `root` crea la cuenta `inerwork` y un servicio de systemd que corre como ella; los agentes nunca trabajan como root. Con otro usuario, o en una Mac, corre como ese usuario.
- Si no hay Node 22 o posterior, baja una copia privada de nodejs.org y revisa su suma de verificación.
- Nada escucha en la máquina: el host llama hacia afuera al servidor.
- Se puede correr otra vez; hace solo lo que falte. Para cambiar de cuenta después: `inerwork-host login claude` o `inerwork-host login codex`.

En Docker, con la imagen de `host/Dockerfile`, el mismo comando pegado dentro del contenedor solo enlaza y pide la cuenta, porque la imagen ya trae todo.

Servidor y host en el mismo VPS, con Docker:

```bash
git clone --branch inerwork/main https://github.com/INERWORK/INERWORK.git /opt/inerwork
cd /opt/inerwork && bash scripts/inerwork-vps-install.sh
docker compose -f host/docker-compose.yml -f host/docker-compose.same-server.yml up -d --build
docker compose -f host/docker-compose.yml -f host/docker-compose.same-server.yml exec -it host \
  inerwork-host start https://SU-DOMINIO --no-service --api-url http://app:8000 --allow-plain-http
```

Red: la dirección HTTPS pública del servidor funciona. Si el servidor solo es privado, Tailscale con `tailscale serve` da HTTPS dentro de la red privada.

## Lo que falta (en orden)

1. **Escritorio**: elegir un servidor además de "This computer" en la app de escritorio. Hoy solo web y celular muestran **Work on a server**.
2. **Mac o Windows como servidor para el celular**: que la instancia local escuche en la dirección de Tailscale, no solo en loopback.
3. **Nube Inerwork**: aprovisionar servidor y host y dejar listo el primer acceso del cliente. Crear VPS cuesta dinero, así que espera la decisión de proveedor.
4. **Rutinas programadas** en el host (hoy las rechaza) y **carpeta con escritura limitada** (sandbox con bubblewrap en Linux).
5. Los skills de la organización que traen archivos no se copian a la carpeta del host.
6. Publicar la imagen `inerwork-host` en GHCR junto con las otras.

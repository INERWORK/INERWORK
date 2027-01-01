# Vincular el servidor del cliente

Especificación corta. El cliente trae un VPS vacío y termina con su Inerwork instalado y su teléfono vinculado.

## El recorrido

1. El cliente apunta dos nombres DNS a su VPS: uno para entrar y otro para la API.
2. Instala Docker, descarga el repositorio y ejecuta un comando:

   ```bash
   git clone --branch inerwork/main https://github.com/INERWORK/INERWORK.git /opt/inerwork
   cd /opt/inerwork && bash scripts/inerwork-vps-install.sh
   ```

   Con licencia, el comando lleva la dirección que entrega Inerwork y pide la clave: [Instalar con licencia](#instalar-con-licencia).

3. Responde los dos nombres, su correo, una contraseña y el nombre de su empresa.
4. El instalador inicia todo y muestra la dirección de acceso.
5. Entra desde su computadora, abre **Settings > Mobile app > Show a code** y lo escanea con la app.

El rótulo de los menús está en inglés porque la consola aún no tiene español.

## Qué hace hoy el escaneo

| Paso | Cómo funciona | Dónde |
|---|---|---|
| Contenido del QR | `inerwork://pair?server=<dirección>&code=<código>`. Sin usuario, contraseña ni sesión | `frontend/src/lib/pairing-api.ts` |
| Crear el código | `POST /api/v1/auth/pairing-codes`. 32 bytes al azar; pide confirmar identidad si la sesión no es reciente | `backend/app/api/routes/v1/auth.py:89`, `services/device_pairing.py:63` |
| Vigencia | 60 segundos, un solo uso | `device_pairing.py:36`, `:118` |
| Confirmar | El teléfono muestra nombre y correo, y no entra hasta que la persona acepta | `frontend/src/components/mobile/pair-device.tsx` |
| Invalidar | Cae si cierra la sesión que lo mostró o cambia la contraseña | `device_pairing.py:95-104` |
| HTTPS | La app rechaza `http` salvo en la propia máquina | `desktop/core/src/lib.rs:27-59`, `:100` |
| Varios servidores | Hasta 20 guardados | `mobile/src-tauri/src/settings.rs:82` |

**Conclusión:** el escaneo vincula un teléfono con un servidor que ya funciona. No entra al VPS ni instala nada, y no debe hacerlo: una app con acceso SSH a servidores de clientes sería un riesgo mucho mayor que un comando.

La app de escritorio sí instala Inerwork, pero en la propia computadora y solo accesible desde ella (`desktop/src-tauri/src/local_stack.rs:1-17`). A un VPS se conecta escribiendo su dirección.

## Qué hay y qué falta

| Pieza | Estado | Tamaño | Riesgo |
|---|---|---|---|
| QR, confirmación y sesión del teléfono | Ya existe | - | - |
| Generar claves y configuración | Ya existe: `scripts/server-init.sh` | - | - |
| HTTPS automático | Ya existe: `docker-compose-traefik.yml` | - | Depende del DNS del cliente |
| Instalador de un comando | **Hecho**: `scripts/inerwork-vps-install.sh`. Falta probarlo en un VPS real | S | Construir tarda y pide memoria |
| Imágenes de Inerwork publicadas | Falta. Después: `--imagenes ghcr.io/inerwork/inerwork --version sha-…` | S | `images.yml` solo publica desde `main` |
| QR en la terminal con la dirección | Falta (fase 2) | S | Ninguno: no lleva secreto |
| Actualizaciones | **Hecho** con licencia: `--actualizar`. Falta probarlo con imágenes reales. Sin licencia sigue `docs/deploy.md` | M | Migraciones sin vuelta atrás automática |
| Licencia por asiento | **Hecho**: [licencia.md](licencia.md). El instalador pide la clave con `--licencia-url` | S | Privacidad y confianza |

## El instalador

Usa los archivos de producción del repositorio sin cambiarlos. En orden:

1. **Revisa** Docker, memoria, los puertos 80, 443, 3000 y 8000, y el DNS. Si algo ocupa un puerto, se detiene: es para un servidor vacío.
2. **Escribe** `backend/.env` con permiso 600 y claves creadas en el servidor. Si el archivo existe, no lo toca.
3. **Construye** las imágenes desde el código, o descarga las publicadas con una versión fija.
4. **Inicia** base, API y trabajador, todavía sin acceso público.
5. **Crea** la cuenta del dueño.
6. **Abre** el acceso con HTTPS y muestra la dirección.

`--solo-configurar` termina en el paso 2 y `--reanudar` continúa después de una falla.

**Por qué crea la cuenta antes de abrir.** La primera cuenta que se registra administra toda la instalación (`services/user.py:428`). Si solo mostrara un enlace de registro, cualquiera que llegara antes que el cliente se quedaría con el servidor. Los certificados nuevos aparecen en registros públicos en minutos, así que no es un caso raro. Por eso el enlace final es de acceso y no de registro.

Deja apagados los avisos de uso a Vstorm y las suscripciones personales ([saas.md](saas.md)). La ejecución de código tampoco se activa: requiere dar acceso a Docker y es una decisión del cliente. No configura correo ni respaldos, y lo dice al final.

## Instalar con licencia

```bash
bash scripts/inerwork-vps-install.sh --licencia-url https://<dirección que entrega Inerwork>
```

Pide la clave sin mostrarla. No la escribas en el comando: los argumentos se ven en la lista de procesos y quedan en el historial. Para automatizarlo, el instalador también la lee de la variable `INERWORK_LICENSE_KEY`.

Cambia tres cosas respecto a la instalación normal:

1. **Consulta la licencia** después de escribir `backend/.env`. Si Inerwork la rechaza, muestra el motivo y no instala nada. Al resolverlo se sigue con `--reanudar`, que conserva el identificador de la instalación.
2. **Descarga** las imágenes y la versión que indica la licencia, en lugar de construirlas. Entra al registro solo mientras descarga y después cierra la sesión, para que Docker no guarde la clave.
3. **Pasa el código a esa versión.** Los archivos de Compose y las imágenes deben salir del mismo commit, así que hace `git checkout` del commit `sha-…`. Si cambiaste a mano un archivo del repositorio, se detiene y dice cuál.

Nada de la respuesta se usa sin revisarlo: registro, imágenes, versión y clave pública deben tener la forma esperada. Una etiqueta que se mueve, como `latest`, se rechaza.

`--reanudar` nunca cambia de versión. Si las imágenes ya están en el servidor, tampoco consulta la licencia.

## Actualizar

```bash
cd /opt/inerwork && bash scripts/inerwork-vps-install.sh --actualizar
```

Solo para instalaciones con licencia. En orden:

1. **Pregunta** la versión vigente. Si es la instalada, no hace nada.
2. **Busca** el código de esa versión y revisa que no haya archivos del repositorio cambiados a mano.
3. **Pide confirmación**, salvo con `--yes`. Inerwork deja de responder unos minutos.
4. **Respalda** la base de datos en `respaldos/`, legible solo por ti.
5. **Descarga** las dos imágenes.
6. **Cambia** el código y la versión, detiene la API y el trabajador, y los inicia de nuevo con las migraciones. Después inicia la consola y el acceso.
7. **Muestra** la versión anterior y el respaldo.

Si algo falla antes del paso 6, la versión instalada sigue funcionando sin cambios. Si falla en el paso 6, Inerwork puede quedar detenido: el comando muestra los datos para volver y los comandos para intentar el inicio otra vez.

Si la licencia está pausada, cancelada o no se reconoce, lo dice y no cambia nada. La versión instalada sigue funcionando.

Lo que no hace:

- No respalda los archivos subidos ni `backend/.env`. La actualización no los borra, pero el respaldo de la base no abre las credenciales guardadas sin ese archivo.
- No borra respaldos ni imágenes anteriores. Las imágenes anteriores sirven para volver; los respaldos ocupan disco y conviene copiarlos fuera del servidor.
- No actualiza las piezas opcionales (ejecución de código, navegador, suscripciones, actualizador) ni un servidor con proxy propio. Si hay alguna activa, se detiene sin cambiar nada.
- No acepta una versión más antigua que la instalada.

### Volver a la versión anterior

Las migraciones no se deshacen solas. Volver significa restaurar el respaldo, y **se pierde todo lo guardado después de crearlo**. Usa los datos que mostró `--actualizar`.

```bash
cd /opt/inerwork
API="docker compose --env-file backend/.env -f docker-compose-prod.yml -f docker-compose-prod.traefik.yml"
CONSOLA="docker compose -p agenticos-frontend --env-file backend/.env -f docker-compose-prod.frontend.yml -f docker-compose-prod.frontend.traefik.yml"

# 1. Detener y restaurar la base de datos.
$API stop app worker
$API exec -T db sh -c 'dropdb --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB" && pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < respaldos/<respaldo>.dump

# 2. Volver al código anterior.
git checkout --detach <código>

# 3. En backend/.env, poner AGENTICOS_VERSION y AGENTICOS_IMAGE_PREFIX anteriores. Después:
$API up -d
$CONSOLA up -d
```

Si el paso 1 falla, no sigas: conserva el respaldo y pide ayuda.

## Requisitos de seguridad

- El QR nunca lleva contraseñas, claves ni sesiones, solo la dirección y un código temporal.
- El código es de un solo uso, vence en 60 segundos y requiere confirmar la cuenta en el teléfono.
- Siempre HTTPS con certificado válido. Sin excepción para direcciones IP.
- Las claves se crean en el servidor del cliente y no salen de él. Inerwork no guarda copia: si el cliente pierde `VAULT_MASTER_KEY`, sus credenciales guardadas no se recuperan.
- Inerwork no conserva SSH ni ninguna entrada permanente al servidor.
- Antes de publicitar un comando `curl … | bash`: servirlo desde un dominio propio, con versión fija y suma de verificación.

## Fase 2: QR en la terminal

Al terminar, el instalador mostraría un QR **solo con la dirección**: `inerwork://pair?server=https://…`. La app lo abriría en la pantalla de acceso y el cliente entraría con su contraseña. Hoy la app exige un código (`desktop/core/src/lib.rs:114`), así que hay que aceptar el enlace sin él y agregar pruebas.

No recomiendo un QR de terminal que inicie sesión. El servidor rechaza códigos que no nacen de una sesión viva (`device_pairing.py:101`), y quitar esa regla dejaría un acceso de administrador en el historial de la terminal y en las capturas de pantalla.

Si el esquema `agenticos://` cambia de nombre, hay que cambiarlo a la vez en `pairing-api.ts`, `desktop/core/src/lib.rs:252`, los dos `tauri.conf.json` y `DESKTOP_DEEP_LINK_SCHEME`. Un cambio parcial rompe el escaneo.

## Fase 3: aviso de licencia

Un envío cada 15 minutos **del servidor del cliente hacia Inerwork**, nunca al revés: identificador de instalación, versión y número de personas activas, sin contenido ni correos. Inerwork responde con la licencia firmada. Cómo funciona y cómo se activa: [licencia.md](licencia.md).

Reglas: informarlo en el contrato; si Inerwork no responde, todo sigue funcionando; una licencia vencida impide agregar personas y descargar versiones, no el servicio ni el acceso a los datos.

## Pruebas pendientes

Probado sin servidor real: configuración, permisos del archivo, respuestas no válidas, puerto ocupado, DNS inexistente, reanudación y orden de los pasos con Docker simulado. Los archivos de Compose aceptan la configuración generada.

La licencia y `--actualizar` tienen pruebas automáticas con Docker y servicio de cobro simulados: `backend/tests/test_inerwork_vps_install.py`.

Falta, en un VPS desechable de 4 vCPU y 8 GB: construcción completa, certificado, acceso, escaneo desde un teléfono y reinicio del servidor. Con licencia, además: descarga desde el registro real, una actualización con migraciones y volver a la versión anterior.

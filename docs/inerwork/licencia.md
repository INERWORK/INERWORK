# Licencia por asiento

Una instalación puede tener una licencia que dice cuántas personas caben. Es opcional: sin `INERWORK_LICENSE_KEY` no se cuenta a nadie ni se envía nada.

## Qué cuenta como asiento

Una cuenta de persona activa, en cualquier organización de la instalación. Los agentes y los contactos de WhatsApp, Slack o el sitio no cuentan. Suspender una cuenta libera su asiento.

## Qué puede y qué no puede hacer la licencia

Inerwork es código abierto con licencia Apache-2.0. Cualquiera puede leerlo, cambiarlo y ejecutarlo, también sin pagar y sin el límite de asientos. La licencia por asiento no lo impide ni pretende hacerlo: paga el servicio de Inerwork.

Cuando se suspende o se cancela:

| Se detiene | Sigue igual |
|---|---|
| Descargar las imágenes de Inerwork | La versión instalada, sin fecha límite |
| Versiones nuevas con `--actualizar` | Las personas que ya están y su acceso |
| Soporte | Los agentes, las conversaciones y los archivos |
| Agregar o reactivar personas | Los datos, que siguen en el servidor del cliente |

## Activarla

En un servidor nuevo, el instalador la pide y escribe estos datos: [Instalar con licencia](vincular-vps.md#instalar-con-licencia).

En una instalación que ya existe, agrégalos a `backend/.env` con lo que entrega Inerwork y reinicia la API y el trabajador. Desde entonces también sirve [`--actualizar`](vincular-vps.md#actualizar), que cambia a las imágenes de la licencia. `INERWORK_INSTALLATION_ID` se crea una vez, por ejemplo con `uuidgen`, y no se cambia: la licencia queda unida a él.

| Variable | Qué es |
|---|---|
| `INERWORK_LICENSE_KEY` | La clave: `inw_lic_` y 43 caracteres. Es secreta y sirve para una sola instalación |
| `INERWORK_LICENSE_URL` | Dirección del servicio de cobro. Solo `https`, salvo `localhost` |
| `INERWORK_LICENSE_PUBLIC_KEY` | Clave pública con la que se comprueba cada respuesta |
| `INERWORK_INSTALLATION_ID` | UUID de la instalación |
| `INERWORK_MANAGED` | `true` solo en la nube de Inerwork |

Con la clave puesta, las tres siguientes son obligatorias: si falta una o está mal escrita, la aplicación no inicia y dice cuál.

## Qué pasa en cada caso

| Situación | Agregar o reactivar personas | Quienes ya están |
|---|---|---|
| Quedan asientos, aunque haya un pago atrasado | Sí | Siguen igual |
| Asientos llenos | No | Siguen igual |
| Licencia suspendida o cancelada | No, y tampoco versiones nuevas | Siguen igual |
| El servicio de cobro no responde | Sí, hasta 14 días desde la última confirmación | Siguen igual |
| Licencia vencida o nunca confirmada | No | Siguen igual |

Nunca se saca a nadie ni se bloquean datos. La primera cuenta siempre se permite.

El rechazo dice cuántos asientos hay, cuántos se usan y dónde sumar más. Antes de rechazar se consulta de nuevo el servicio, como máximo una vez cada 20 segundos, para que un asiento recién comprado cuente de inmediato.

Invitar por correo a alguien sin cuenta también se rechaza cuando no hay lugar, para que lo sepa quien invita. Una invitación no aparta un asiento. Crear un enlace de invitación, o invitar a alguien que ya tiene cuenta, no pide asiento.

## Qué se envía

El trabajador avisa cada 15 minutos (`seat-license-heartbeat`): identificador de la instalación, versión y número de personas activas. Sin nombres, correos ni contenido.

En la nube de Inerwork (`INERWORK_MANAGED=true`) se envía además el enlace para que el dueño elija su primera contraseña. Dura 48 horas, se renueva en cada aviso y deja de enviarse cuando el dueño pone su contraseña o entra.

La última respuesta se guarda en Redis y su firma se comprueba en cada lectura. Si Redis no responde, cada proceso usa lo último que recibió.

## Consultarla

`GET /api/v1/admin/license`, solo para quien administra la instalación: plan, estado, asientos, asientos en uso, página para sumar más, última confirmación y vencimiento. La clave no aparece. La consola todavía no tiene una pantalla para esto.

Si no se confirma, busca `seat_license_heartbeat_failed` en los registros del trabajador: `http_401` es una clave desconocida y `http_409`, una clave que pertenece a otra instalación.

## Preparar una instalación vacía

```bash
agenticos cmd provision-owner --email ana@example.com --name "Ana Ruiz" --org "Taller Ruiz"
```

Crea la primera cuenta como administradora, su organización y el registro solo por invitación, y envía un aviso. La contraseña se genera al azar y no se muestra: el dueño entra con su enlace. No agrega proveedor ni modelo; queda solo el borrador de asistente que recibe toda organización nueva.

Ejecutarlo otra vez no cambia nada y envía otro aviso. Si la instalación ya es de otra cuenta, se niega.

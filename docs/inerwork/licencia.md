# Licencia por asiento

Una instalación puede tener una licencia que dice cuántas personas caben. Es opcional: sin `INERWORK_LICENSE_KEY` no se cuenta a nadie ni se envía nada.

## Qué cuenta como asiento

Una cuenta de persona activa, en cualquier organización de la instalación. Los agentes y los contactos de WhatsApp, Slack o el sitio no cuentan. Suspender una cuenta libera su asiento.

## Activarla

En `backend/.env`, con los datos que entrega Inerwork. Reinicia la API y el trabajador después.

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
| Licencia suspendida o cancelada | No | Siguen igual |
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

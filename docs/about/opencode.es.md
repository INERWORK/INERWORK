---
source_sha: "de74f6882184"
title: "Inerwork vs OpenCode"
seo_title: "Inerwork vs OpenCode: herramientas de agents open source"
description: "OpenCode: agent de código MIT para un desarrollador. Inerwork: plataforma Apache-2.0 para los agents de IA de una empresa, con roles, budgets y auditoría."
---

# Inerwork vs OpenCode { #inerwork-vs-opencode }

OpenCode es un agent de programación de código abierto con licencia MIT. Se ejecuta en una terminal, una app de escritorio o un IDE y se conecta a más de 75 providers de modelos. Es una opción sólida para un desarrollador que quiere su propio agent en su propio repositorio. Inerwork también es de código abierto, y está construido para otro trabajo: muchos agents, muchos usuarios, un único despliegue gobernado.

Mantenido por el equipo de Inerwork. Fuentes revisadas el 21 de octubre de 2026. Versión de referencia de Inerwork: v1.10.0. Alcance de OpenCode: su documentación en opencode.ai, incluidas las páginas de la Console de OpenCode 2 bajo `/v2/`, y el repositorio `anomalyco/opencode` en v1.19.3, de la línea 1.x, no un despliegue empresarial probado.

Las funciones de Inerwork se actualizaron el 27 de noviembre de 2026 con v1.95.0. La fecha de revisión del proveedor indicada arriba no cambia; esto no es una nueva auditoría de precios.

## De un vistazo { #at-a-glance }

| Área | OpenCode | Inerwork |
| --- | --- | --- |
| Para quién es | Un desarrollador, en un repositorio | Una organización: equipos de negocio, usuarios finales e ingenieros |
| Dónde se ejecuta | La máquina del desarrollador; `opencode serve` para un servidor HTTP local | Un servicio compartido en tu infraestructura |
| Código | MIT | Apache-2.0 |
| Modelos | Más de 75 providers a través de Models.dev, incluidos locales | 28 providers, incluidos locales |
| Usuarios y acceso | Un usuario; los workspaces de Console tienen propietarios, administradores y miembros | Organizaciones, seis roles, 33 permisos, concesiones por recurso |
| Aprobaciones | `allow`, `ask` o `deny` por herramienta, respondidos desde el teclado | Una persona con `approvals:decide`, desde una cola compartida |
| Control del gasto | Budgets mensuales para un workspace de Console y para cada miembro | Un budget por agent y por organización, comprobado antes de cada petición al modelo |
| Auditoría | No documentada | Registro de auditoría con evidencia de manipulación |
| Precio | Gratis; opcionalmente créditos de Console de pago por uso, Go a $10 o Go Plus a $40 al mes; Enterprise por puesto | Sin cuota de licencia; uso del modelo e infraestructura |

## Dónde Inerwork va más allá { #where-inerwork-goes-further }

### Hecho para muchas personas, no para una { #built-for-many-people-not-one }

OpenCode guarda las claves de los providers en un archivo en la máquina del desarrollador y no tiene modelo de usuarios ni de roles en la herramienta de código abierto. Inerwork tiene [organizaciones](../concepts.md#organizations), [roles y concesiones](../permissions.md#layer-3-visibility-and-grants) e [inicio de sesión con el directorio](../directory.md#signing-in-with-a-directory-account). Las claves están en un [vault sellado por organización](../secrets.md#envelope-encryption) y ningún endpoint las devuelve nunca.

### Agents que atienden a usuarios finales { #agents-that-serve-end-users }

Las superficies de OpenCode son para el desarrollador: TUI, escritorio, IDE y un servidor local. Un agent de Inerwork responde a personas que nunca instalan nada, a través de un [widget](../channels.md#the-website-widget), una [página alojada](../channels.md#a-hosted-page), [Slack, Telegram o Mattermost](../channels.md#slack), o la [API HTTP](../channels.md#the-public-api).

### Gobernanza registrada en el servidor { #governance-recorded-on-the-server }

Los permisos de OpenCode protegen la máquina del desarrollador. Inerwork registra cada run con su versión, superficie, coste y estado en el [historial de runs](../governance.md#what-run-history-shows). Los [budgets](../governance.md#enforcement-is-before-the-request) detienen a un agent antes de la siguiente petición al modelo, y el [registro de auditoría](../governance.md#audit) registra quién cambió qué.

### Conocimiento más allá del repositorio { #knowledge-beyond-the-repository }

OpenCode lee el repositorio y lo que devuelvan los servidores MCP. Inerwork guarda los documentos de la empresa en [colecciones](../file-processing.md#rag-document-ingestion), con parsing por colección y sincronización desde Drive, S3, SharePoint, sitios web y git.

## Cuándo OpenCode es la herramienta adecuada { #when-opencode-is-the-right-tool }

- Un desarrollador quiere un agent de programación de código abierto con libre elección de provider.
- El trabajo está en un repositorio, y decide la persona que está al teclado.
- Quieres que el agent se ejecute por completo en la propia máquina del desarrollador.

## Úsalos juntos { #use-them-together }

Un desarrollador puede usar OpenCode con cualquier modelo para escribir una nueva [capability](../howto/add-capability.md) para Inerwork. Una vez fusionada, los equipos de negocio la activan en sus agents.

## Pruébalo con una tarea { #try-it-on-one-task }

Responde en ambos a la pregunta del [manual compartido](../howto/first-document-agent.md). Después pasa el resultado a cinco compañeros y comprueba quién puede hacer una pregunta de seguimiento, cuánto cuesta y qué registro queda. Registra el resultado con el [método de comparación](comparison.md#a-shared-trial).

## Preguntas frecuentes { #frequently-asked-questions }

### ¿Inerwork es una alternativa a OpenCode? { #is-inerwork-an-alternative-to-opencode }

No para programar en un repositorio. OpenCode es un agent de programación para un desarrollador. Inerwork es una plataforma para muchos agents y muchos usuarios, con roles, budgets y registros de auditoría.

### ¿OpenCode e Inerwork son ambos de código abierto? { #are-opencode-and-inerwork-both-open-source }

Sí. OpenCode es MIT e Inerwork es Apache-2.0, y ambos pueden usar modelos locales.

### ¿Se pueden compartir los agents de Inerwork con personas que no programan? { #can-inerwork-agents-be-shared-with-people-who-do-not-code }

Sí. Responden a través de un widget, una página alojada, Slack, Microsoft Teams, Telegram, Mattermost, correo electrónico o la API HTTP, sin nada que instalar.

### ¿OpenCode puede ayudar a construir capabilities de Inerwork? { #can-opencode-help-build-inerwork-capabilities }

Sí. Una capability es Python tipado en el repositorio, y OpenCode puede ayudar a escribirla y probarla con cualquier modelo.

## Comparativas relacionadas { #related-comparisons }

[Inerwork vs Claude Code](claude-code.md) · [Inerwork vs OpenAI Codex](codex.md) · [Inerwork vs n8n](n8n.md) · [Todas las comparativas](comparison.md)

## Fuentes { #sources }

- [OpenCode](https://opencode.ai): posicionamiento y superficies.
- [Repositorio](https://github.com/anomalyco/opencode): la licencia MIT y las versiones publicadas.
- [Providers](https://opencode.ai/docs/providers/): más de 75 providers y modelos locales.
- [Permisos](https://opencode.ai/docs/permissions/): `allow`, `ask` y `deny`.
- [Console models](https://opencode.ai/v2/docs/console/models/), [Go](https://opencode.ai/v2/docs/console/go/) y [Enterprise](https://opencode.ai/docs/enterprise/): workspaces, budgets, planes de pago y Enterprise por puesto.

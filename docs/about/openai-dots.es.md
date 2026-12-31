---
title: "Inerwork vs OpenAI dots"
seo_title: "Inerwork vs OpenAI dots: una alternativa autoalojada"
description: "OpenAI dots son agents siempre activos en ChatGPT, cada uno con un ordenador en la nube. Compáralos con Inerwork: tus servidores, cualquier modelo, reglas en código."
source_sha: "7ab18f9e6ce4"
---

# Inerwork vs OpenAI dots { #inerwork-vs-openai-dots }

OpenAI dots son agents siempre activos dentro de ChatGPT. Cada dot tiene su propio ordenador y navegador en la nube, trabaja con miles de apps conectadas y responde en ChatGPT, Slack y Microsoft Teams. Inerwork te da el mismo tipo de compañero - un agent con herramientas, navegador, sandbox y horario - en una infraestructura que controlas, con cualquier modelo y con límites que la plataforma hace cumplir, en lugar de solo pedirlos.

Si tu empresa ya vive en ChatGPT y tu plan y tu región incluyen dots, son la forma más rápida de probar un compañero de IA. Si necesitas que los agents, los datos y las reglas sigan siendo tuyos, Inerwork está hecho para eso.

Mantenido por el equipo de Inerwork. Fuentes revisadas el 21 de octubre de 2026. Versión de referencia de Inerwork: v1.10.0. Alcance de dots: el anuncio de OpenAI del 29 de septiembre de 2026, las preguntas frecuentes de su centro de ayuda y la cobertura de prensa; no una cuenta probada.

Las funciones de Inerwork se actualizaron el 27 de noviembre de 2026 con v1.95.0. La fecha de revisión del proveedor indicada arriba no cambia; esto no es una nueva auditoría de precios.

## De un vistazo { #at-a-glance }

| Área | OpenAI dots | Inerwork |
| --- | --- | --- |
| Qué obtienes | Agents siempre activos en ChatGPT, cada uno con un ordenador en la nube | Tantos agents como quieras, cada uno un spec versionado |
| Dónde se ejecuta | La nube de OpenAI | Tu infraestructura, con Docker Compose |
| Código | Propietario | Apache-2.0 |
| Modelos | Solo OpenAI | 28 providers, incluidos modelos locales |
| Herramientas | Más de 4.000 apps conectadas, un navegador y un ordenador por dot | Más de 4.700 servidores MCP en la galería, un navegador, una sandbox de código, tus propias capabilities |
| Canales | ChatGPT, Slack, Microsoft Teams; SMS anunciado | Chat web, widget, página alojada, API HTTP, WebSocket, Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, correo electrónico, iMessage, llamadas telefónicas |
| Reglas | Reglas propias para permitir, bloquear o pedir aprobación; un modelo revisa las acciones de riesgo | Aprobaciones que la plataforma comprueba antes de que se ejecute una herramienta; listas de herramientas permitidas |
| Control del gasto | Incluido en el plan | Un budget mensual por agent y por organización, comprobado antes de cada petición al modelo |
| Disponibilidad | Planes Pro y Business Premium; Pro no se ofreció al lanzamiento en el EEE, Suiza ni Reino Unido | Donde lo despliegues |

## Dónde llega más lejos Inerwork { #where-inerwork-goes-further }

### Reglas que hace cumplir la plataforma { #rules-the-platform-enforces }

OpenAI describe las reglas propias como pautas que un dot sigue, con un modelo que revisa las acciones de riesgo. En Inerwork, la plataforma comprueba una [aprobación](../governance.md#approvals) antes de que se ejecute la herramienta, decida lo que decida el modelo, y una conexión MCP puede [permitir solo las herramientas que elijas](../mcp.md#which-tools-and-who-decides). Un [budget](../governance.md#enforcement-is-before-the-request) detiene un run antes de la petición al modelo que lo superaría.

### Tus servidores, tu región { #your-servers-your-region }

Los dots se ejecutan en la nube de OpenAI y, al lanzamiento, el plan Pro no se ofrecía en el EEE, Suiza ni Reino Unido. Inerwork se ejecuta [donde lo despliegues](../deploy.md), guarda conversaciones y documentos en [tu propio Postgres](../data-protection.md#where-personal-data-lives) y puede funcionar con un [modelo local](../models.md#providers), así que tus prompts y documentos no salen de tu red.

### Cualquier modelo, no el de un solo proveedor { #any-model-not-one-vendors }

Un dot piensa con los modelos de OpenAI. Un agent de Inerwork usa un [perfil de modelo](../models.md#a-model-profile) sobre 28 providers, con fallbacks, así que un agent puede funcionar con Claude, otro con un modelo local, y cambiar de provider es un solo ajuste.

### Un registro que puedes auditar { #a-record-you-can-audit }

Cada run de Inerwork queda en [Activity](../governance.md#audit) con sus pasos, coste y resultado, y el registro de auditoría es a prueba de manipulaciones. El inicio de sesión pasa por tu directorio [OIDC, LDAP o Kerberos](../directory.md#signing-in-with-a-directory-account).

## Cuándo bastan los dots { #when-dots-are-enough }

- Tu empresa ya trabaja en ChatGPT, y tu plan y tu región incluyen dots.
- Los modelos de OpenAI, su nube y sus apps conectadas cumplen tus requisitos.
- Quieres un asistente que vigile tus apps y proponga trabajo sin infraestructura que mantener. Inerwork cubre el trabajo programado y por eventos con [rutinas](../features.md#triggers-so-an-agent-runs-without-you), que alguien configura.

## Preguntas frecuentes { #frequently-asked-questions }

### ¿Inerwork es una alternativa a OpenAI dots? { #is-inerwork-an-alternative-to-openai-dots }

Sí, si quieres agents siempre activos que alojas tú. Los agents de Inerwork tienen herramientas, navegador, sandbox de código y rutinas, se ejecutan en tu infraestructura con cualquier modelo y responden en el chat web, Slack, Microsoft Teams, Telegram, Mattermost, SMS, correo electrónico y la API.

### ¿Puede Inerwork trabajar mientras nadie chatea? { #can-inerwork-work-while-nobody-is-chatting }

Sí. Una rutina arranca un agent según un horario o ante un evento, como una issue de GitHub, un correo o un webhook firmado, y sus runs se presupuestan y registran como cualquier otro.

### ¿Dónde se ejecutan los dots y dónde Inerwork? { #where-do-dots-run-and-where-does-inerwork-run }

Los dots se ejecutan en la nube de OpenAI. Inerwork se ejecuta en tus propios servidores o en tu cuenta de nube y guarda sus datos en tu propio Postgres.

## Comparativas relacionadas { #related-comparisons }

[Inerwork vs ChatGPT](chatgpt.md) · [Inerwork vs Grok Bot](grok-bot.md) · [Inerwork vs Viktor](viktor.md) · [Todas las comparativas](comparison.md)

## Fuentes { #sources }

- [The Next Web: OpenAI launches dots](https://thenextweb.com/news/openai-dots-always-on-ai-agents-cloud-computers-devday): agents siempre activos, un ordenador en la nube por dot, apps, Slack y Teams, planes.
- [OpenAI Help: dots privacy, security and safety FAQ](https://help.openai.com/mr-in/articles/20001529-dots-privacy-security-and-safety-faqs): reglas propias, revisión de acciones de riesgo, qué queda en manos del usuario.

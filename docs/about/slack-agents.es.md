---
title: "Inerwork vs agents en Slack"
seo_title: "Inerwork vs Claude Tag y Slackbot: agents en Slack"
description: "Compara Claude Tag y Slackbot con Inerwork: el agent de un proveedor en una herramienta, o agents de empresa en Slack, Teams, correo y teléfono."
source_sha: "1ad112430557"
---

# Inerwork vs agents en Slack { #inerwork-vs-agents-in-slack }

En 2026 el «compañero de IA en el canal» llegó a las herramientas que la gente ya usa. Claude Tag lleva a Claude, de Anthropic, a los canales de Slack como miembro compartido del equipo, con límites de gasto por organización y por canal. Slackbot, de Salesforce, se convirtió en un agent personal que dirige el trabajo a Agentforce y a agents de terceros. Ambos se instalan con un clic. Inerwork también lleva los agents propios de la empresa a Slack, y a la vez a Microsoft Teams, el correo electrónico, los SMS y el teléfono, con cualquier modelo y en tus servidores.

Mantenido por el equipo de Inerwork. Fuentes revisadas el 26 de noviembre de 2026. Versión de referencia de Inerwork: v1.95.0. Alcance: el anuncio de Claude Tag de Anthropic del 23 de junio de 2026 y el anuncio de Slackbot de Salesforce del 13 de enero de 2026; no workspaces probados.

## De un vistazo { #at-a-glance }

| Área | Claude Tag | Slackbot | Inerwork |
| --- | --- | --- | --- |
| Qué es | Claude como miembro compartido del equipo en los canales de Slack | Un agent personal en Slack y puerta de entrada a Agentforce y otros agents | Agents de empresa con propietarios, versiones y budgets, en muchos canales |
| Dónde trabaja | Slack; otras plataformas anunciadas | Slack | Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, correo electrónico, iMessage, llamadas telefónicas, chat web, widget, página alojada, API HTTP |
| Modelos | Solo Claude | A elección de Salesforce | 28 providers, incluidos locales; un modelo distinto por agent |
| Dónde se ejecuta | Nube de Anthropic | Nube de Salesforce | Tu infraestructura |
| Control del gasto | Límites de gasto en tokens por organización y por canal | Ediciones y créditos de Salesforce | Un budget mensual por agent y por organización, comprobado antes de cada petición al modelo |
| Aprobaciones | No descritas | Funciona con los permisos del usuario | Aprobación por capability, herramienta y conexión MCP, como [botones en el chat](../channels.md#approvals-and-questions-as-buttons) |
| Auditoría | En las herramientas de administración de Claude | En Slack y Salesforce | Un único registro de auditoría con detección de manipulaciones para todos los canales |
| Precios | Incluido en los planes Claude Team y Enterprise | Slack Business+ y Enterprise+ | Sin coste de licencia ni por puesto; el uso de modelos a las tarifas de tu provider |

## Dónde llega más lejos Inerwork { #where-inerwork-goes-further }

### Un agent en cada herramienta, no una herramienta por agent { #one-agent-in-every-tool-not-one-tool-per-agent }

El agent de cada proveedor vive en un producto. Una empresa en Slack y Teams, con clientes por correo y teléfono, acaba con varios asistentes que saben cosas distintas. Un agent publicado de Inerwork responde en [Slack](../channels.md#slack), [Microsoft Teams](../channels.md#microsoft-teams), por [correo electrónico](../channels.md#email), [SMS](../channels.md#sms) y [llamadas telefónicas](../voice.md#telephone-calls) con un solo conjunto de instrucciones, una base de conocimiento, un budget y un registro de auditoría.

### Cualquier modelo, por agent { #any-model-per-agent }

Claude Tag usa Claude. Inerwork puede usar Claude en un agent y otro provider en el siguiente, y cambiar un [perfil de modelo](../models.md#a-model-profile) sin volver a publicar los agents que lo usan.

### Un budget por agent { #a-budget-per-agent }

Claude Tag limita el gasto por organización y por canal. Inerwork limita cada agent, comprueba el límite [antes de cada petición al modelo](../governance.md#enforcement-is-before-the-request) y carga el [trabajo delegado](../governance.md#delegation-spends-the-parents-budget) al agent que lo delegó.

### Aprobaciones donde surge la petición { #approvals-where-the-request-happens }

Una llamada a herramienta que necesita una decisión aparece como [botones en el mismo chat](../channels.md#approvals-and-questions-as-buttons), o en la consola y la app de teléfono, para las personas que elijas. Las peticiones de un usuario vinculado [se ejecutan como esa persona](../channels.md#slack).

### Tus servidores { #your-servers }

Las conversaciones de tus canales se quedan en tu infraestructura. Consulta [qué sale por defecto](../data-protection.md#nothing-leaves-by-default).

## Cuándo encaja mejor un agent de Slack { #when-a-slack-agent-is-the-better-fit }

- Toda la empresa está en Slack y con un único proveedor de modelos, y la instalación con un clic importa más que el control.
- La gente quiere un asistente personal en Slack más que agents de empresa con propietarios y budgets.
- No hay nadie disponible para desplegar y operar una plataforma.

## Preguntas frecuentes { #frequently-asked-questions }

### ¿Puede Inerwork usar Claude en Slack como Claude Tag? { #can-inerwork-use-claude-in-slack-like-claude-tag }

Sí. Un agent de Inerwork puede ejecutarse con Claude y responder en Slack, mientras otro agent en Microsoft Teams usa un modelo distinto. Ambos escriben en el mismo registro de auditoría y gastan de sus propios budgets.

### ¿Funciona Inerwork también en Microsoft Teams? { #does-inerwork-work-in-microsoft-teams-too }

Sí. El mismo agent publicado responde a la vez en Teams, Slack y los demás canales.

### ¿Está disponible Claude Tag fuera de Slack? { #is-claude-tag-available-outside-slack }

En su lanzamiento en junio de 2026, Claude Tag funcionaba en Slack, con otras plataformas anunciadas. Consulta la página actual de Anthropic.

## Comparativas relacionadas { #related-comparisons }

[Inerwork vs Claude](claude-apps.md) · [Inerwork vs Viktor](viktor.md) · [Inerwork vs Copilot Studio](copilot-studio.md) · [Todas las comparativas](comparison.md)

## Fuentes { #sources }

- [Introducing Claude Tag](https://www.anthropic.com/news/introducing-claude-tag): el agent de Slack y sus límites de gasto.
- [Anuncio de Slackbot](https://www.salesforce.com/news/press-releases/2026/01/13/slackbot-announcement/): Slackbot como agent personal y puerta de entrada a otros agents.

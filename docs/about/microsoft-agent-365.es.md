---
title: "Inerwork vs Microsoft Agent 365"
seo_title: "Inerwork vs Microsoft Agent 365: gobernar agents por tu cuenta"
description: "Agent 365 es el plano de control de Microsoft para los agents de Microsoft 365. Compáralo con Inerwork: crear, ejecutar y gobernar agents en tus servidores."
source_sha: "4a22f9a3a3ef"
---

# Inerwork vs Microsoft Agent 365 { #inerwork-vs-microsoft-agent-365 }

Microsoft Agent 365 es un plano de control para los agents de una empresa - los de Microsoft, los creados en Copilot Studio y algunos de otros proveedores - con políticas, seguridad y gestión del ciclo de vida en Entra y Purview. Inerwork es donde los agents se crean y se gobiernan: una sola capa autoalojada con el constructor, el entorno de ejecución, los permisos, los budgets y el registro de auditoría juntos.

Si tu empresa funciona con Microsoft 365 y quiere inventariar y vigilar los agents que ya tiene, Agent 365 encaja en ese entorno. Si quieres los propios agents, y las reglas sobre ellos, en una infraestructura que controlas y con cualquier modelo, Inerwork hace ambas cosas en un solo lugar.

Mantenido por el equipo de Inerwork. Fuentes revisadas el 21 de octubre de 2026. Versión de referencia de Inerwork: v1.10.0. Alcance de Agent 365: la disponibilidad general de Microsoft hacia el 1 de mayo de 2026 según la prensa; no un tenant probado. Para crear agents en el ecosistema de Microsoft, consulta [Inerwork vs Copilot Studio](copilot-studio.md).

Las funciones de Inerwork se actualizaron el 27 de noviembre de 2026 con v1.95.0. La fecha de revisión del proveedor indicada arriba no cambia; esto no es una nueva auditoría de precios.

## De un vistazo { #at-a-glance }

| Área | Microsoft Agent 365 | Inerwork |
| --- | --- | --- |
| Qué obtienes | Un plano de control sobre agents creados en otro sitio | El constructor, el entorno de ejecución y el gobierno en una capa |
| Dónde se ejecuta | La nube de Microsoft | Tu infraestructura, con Docker Compose |
| Código | Propietario | Apache-2.0 |
| Identidad | Microsoft Entra ID | Inicio de sesión único OIDC, LDAP y Kerberos, incluido Entra ID |
| Políticas y auditoría | Purview, prevención de pérdida de datos, ciclo de vida | Roles y permisos por recurso, aprobaciones, budgets antes de cada petición al modelo, un registro de auditoría a prueba de manipulaciones |
| Modelos | A través de los agents que gobierna | 28 providers, incluidos modelos locales |
| Precio | Licencias de Microsoft 365 | Sin coste de licencia; pagas a los providers de modelos y la infraestructura |

## Dónde llega más lejos Inerwork { #where-inerwork-goes-further }

### Gobierno donde se ejecuta el agent { #governance-where-the-agent-runs }

Un plano de control vigila agents que se ejecutan en otro sitio. Inerwork [comprueba el budget](../governance.md#enforcement-is-before-the-request) y [la aprobación](../governance.md#approvals) en el mismo proceso que llama al modelo y a la herramienta, así que una regla se cumple en el momento en que importa, no se informa después.

### Fuera de la nube de un solo proveedor { #outside-one-vendors-cloud }

Agent 365 vive en la nube y las licencias de Microsoft. Inerwork se ejecuta [donde lo despliegues](../deploy.md), inicia sesión con tu [directorio](../directory.md#signing-in-with-a-directory-account) - incluido Entra ID - y funciona con [cualquiera de los 28 providers de modelos](../models.md#providers).

### Abierto para leerlo y ampliarlo { #open-to-read-and-extend }

Inerwork es Apache-2.0. Un auditor puede leer cómo se hace cumplir una regla, y un ingeniero puede [añadir una capability](../howto/add-capability.md) en Python tipado.

## Cuándo basta con Agent 365 { #when-agent-365-is-enough }

- Tu empresa se estandariza en Microsoft 365, y tus agents se crean en Copilot Studio o en productos de Microsoft.
- Necesitas un inventario único de agents en las herramientas de Microsoft con las políticas de Purview.
- Tus agents deben gobernarse dentro de Microsoft 365 con Entra y Purview. Inerwork responde en [Microsoft Teams](../channels.md#microsoft-teams), pero gobierna sus agents en su propia consola y su propio registro de auditoría.

## Preguntas frecuentes { #frequently-asked-questions }

### ¿Inerwork es una alternativa a Microsoft Agent 365? { #is-inerwork-an-alternative-to-microsoft-agent-365 }

Para una empresa que quiere crear, ejecutar y gobernar sus agents en un solo lugar que controla, sí. Agent 365 gobierna agents en el entorno de Microsoft; Inerwork es la capa que los crea y los ejecuta, con las reglas en el mismo sitio.

### ¿Puede Inerwork iniciar sesión con Microsoft Entra ID? { #can-inerwork-sign-in-with-microsoft-entra-id }

Sí. Inerwork inicia sesión mediante OIDC, y Entra ID es un provider OIDC; los grupos del directorio se asignan a roles.

## Comparativas relacionadas { #related-comparisons }

[Inerwork vs Copilot Studio](copilot-studio.md) · [Inerwork vs OpenAI Frontier](openai-frontier.md) · [Inerwork vs Gemini Enterprise](gemini-enterprise.md) · [Todas las comparativas](comparison.md)

## Fuentes { #sources }

- [Help Net Security: Copilot Studio security and governance updates](https://www.helpnetsecurity.com/2026/05/14/copilot-studio-security-governance-updates/): Agent 365 como plano de control, políticas, seguridad y ciclo de vida.

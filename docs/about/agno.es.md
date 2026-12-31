---
title: "Inerwork vs Agno AgentOS"
seo_title: "Inerwork vs Agno AgentOS: dos productos, nombres parecidos"
description: "Inerwork y Agno AgentOS son productos distintos. Compara un framework de Python con un plano de control alojado y una plataforma Apache-2.0."
source_sha: "5b60e1dbcbaa"
---

# Inerwork vs Agno AgentOS { #inerwork-vs-agno-agentos }

Los nombres se parecen y los productos no son iguales. Agno es un framework de agents en Python con un runtime llamado AgentOS y un plano de control que se vende como servicio; desde la versión 3.2 también describe un «Company OS» con rutinas y tareas. Inerwork es una aplicación completa para los agents de una empresa: una consola en el navegador para equipos de negocio, gobernanza y canales, todo con Apache-2.0 en tus propios servidores. Inerwork se ejecuta sobre [Pydantic AI](https://ai.pydantic.dev/), un framework comparable al de Agno.

Mantenido por el equipo de Inerwork. Fuentes revisadas el 26 de noviembre de 2026. Versión de referencia de Inerwork: v1.95.0. Alcance de Agno: su página de precios, la documentación del plano de control, las notas de la versión 3.2 y el repositorio `agno-agi/agno`; no una cuenta probada.

## De un vistazo { #at-a-glance }

| Área | Agno AgentOS | Inerwork |
| --- | --- | --- |
| Qué es | Un framework de Python, un runtime autoalojado y un plano de control alojado | Una aplicación donde un equipo de negocio crea, ejecuta y gobierna los agents de la empresa |
| Quién crea los agents | Desarrolladores, en Python | Equipos de negocio en el navegador; los ingenieros lo amplían con capabilities en código |
| Licencia | Apache-2.0 para el framework y el runtime; el plano de control es cerrado | Apache-2.0 para toda la aplicación; consulta las [licencias de los componentes incluidos](../licenses.md) |
| Dónde se ejecuta | Runtime en tus servidores; plano de control como SaaS, autoalojado solo como complemento Enterprise | Tu infraestructura, todas las partes |
| Control del gasto | No descrito | Un budget mensual por agent y por organización, comprobado antes de cada petición al modelo |
| Aprobaciones | Las resuelve un administrador en el plano de control o mediante la API | Aprobación por capability, herramienta y conexión MCP, decidida por las personas que elijas |
| Acceso | JWT de cualquier proveedor de identidad; SAML como complemento de pago | SSO con OIDC, LDAP y Kerberos en todos los despliegues |
| Tenants | Aislamiento opcional de datos por usuario para despliegues multi-tenant; organizaciones separadas en un despliegue no descritas | Muchas organizaciones en un despliegue |
| Canales | Slack, Telegram, WhatsApp, Discord | Chat web, widget, página alojada, API HTTP, WebSocket, Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, correo electrónico, iMessage, llamadas telefónicas |
| Precios | Plano de control gratuito para un AgentOS local; Pro 150 USD al mes por una conexión y tres puestos; SAML +300 USD al mes; Enterprise | Sin coste de licencia; el uso de modelos a las tarifas de tu provider |

## Dónde llega más lejos Inerwork { #where-inerwork-goes-further }

### Un producto para el negocio, no solo para desarrolladores { #a-product-for-the-business-not-only-for-developers }

Con Agno, un agent es código Python que escribe y despliega un desarrollador. En Inerwork un responsable de negocio escribe las instrucciones, activa [capabilities](../reference/capabilities.md), vincula conocimiento y [publica una versión](../concepts.md#version). Los ingenieros añaden capabilities en Python tipado, y [la configuración solo alcanza lo que el código registró](../features.md).

### Toda la aplicación es de código abierto { #the-whole-application-is-open-source }

El framework y el runtime de Agno son Apache-2.0, pero el plano de control que los supervisa y gestiona es un producto alojado, y ejecutarlo tú mismo es un complemento Enterprise. Todas las partes de Inerwork, incluida la consola, la gobernanza y los canales, son Apache-2.0 y se ejecutan en tus servidores.

### Gobernanza incluida { #governance-included }

Inerwork comprueba los [budgets](../governance.md#enforcement-is-before-the-request) antes de cada petición al modelo, detiene los runs a la espera de [aprobaciones](../governance.md#approvals), escribe un [registro de auditoría con detección de manipulaciones](../governance.md#audit) y atiende a [muchas organizaciones](../concepts.md#organizations) desde un despliegue. Agno documenta un aislamiento opcional de datos por usuario, pero no budgets ni organizaciones separadas en un despliegue, y SAML cuesta aparte.

## Cuándo encaja mejor Agno { #when-agno-is-the-better-fit }

- Tu equipo escribe agents en Python y quiere un framework con runtime, no una consola para usuarios de negocio.
- Necesitas WhatsApp hoy; Inerwork no tiene canal de WhatsApp.
- Un plano de control alojado te encaja mejor que operar uno propio.

## No es el mismo producto { #not-the-same-product }

En 2026 muchos proveedores usan «agent OS» y «agentic OS», así que el nombre por sí solo dice poco. Inerwork es la plataforma de código abierto en [github.com/Forks-inc/agenticos](https://github.com/Forks-inc/agenticos). Agno AgentOS forma parte del framework Agno, en [agno.com](https://www.agno.com). No comparten código.

## Preguntas frecuentes { #frequently-asked-questions }

### ¿Es Inerwork lo mismo que Agno AgentOS? { #is-inerwork-the-same-as-agno-agentos }

No. Inerwork es una aplicación Apache-2.0 para los agents de una empresa. Agno AgentOS es el runtime del framework de Python Agno, con un plano de control alojado aparte.

### ¿Puedo usar Inerwork con mi propio framework de agents? { #can-i-use-inerwork-with-my-own-agent-framework }

Inerwork ejecuta los agents sobre Pydantic AI y se amplía con capabilities en Python. También se conecta a agents externos por A2A y a herramientas por MCP, y es él mismo un servidor MCP.

### ¿Cuál cuesta menos? { #which-one-costs-less }

El framework y el runtime de Agno son gratuitos; su plano de control empieza en 150 USD al mes por una conexión y tres puestos, y SAML cuesta 300 USD al mes más. Inerwork no tiene coste de licencia ni por puesto; pagas los modelos y la infraestructura.

## Comparativas relacionadas { #related-comparisons }

[Inerwork vs Kortix](kortix.md) · [Inerwork vs Claude Managed Agents](claude-managed-agents.md) · [Todas las comparativas](comparison.md)

## Fuentes { #sources }

- [Precios de Agno](https://www.agno.com/pricing): planes y complementos del plano de control.
- [Plano de control de AgentOS](https://docs.agno.com/agent-os/control-plane): cómo se conectan el runtime y el plano de control.
- [The rise of AgentOS](https://www.agno.com/blog/the-rise-of-agentos): la descripción de AgentOS según Agno.
- [Security and auth](https://docs.agno.com/features/security-and-auth): el aislamiento opcional de datos por usuario y sus límites.
- [`agno-agi/agno`](https://github.com/agno-agi/agno): el framework, su licencia y la versión 3.2.

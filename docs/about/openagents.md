---
title: "Inerwork vs OpenAgents"
seo_title: "Inerwork vs OpenAgents: build and govern, or collaborate"
description: "Compare OpenAgents and Inerwork, both Apache-2.0: a workspace where people and outside agents collaborate against a platform that builds and governs agents."
---

# Inerwork vs OpenAgents

OpenAgents calls itself "the collaboration OS for people and AI agents". Its workspaces work like a team chat where people and agents share threads, a browser, issues and routines, and its launcher connects around 27 agent runtimes such as Claude Code, Codex, Gemini CLI and Cursor. Both products are Apache-2.0, self-hosted and have desktop and phone apps. The difference: OpenAgents coordinates agents built elsewhere, while Inerwork builds, runs and governs the company's own agents.

Maintained by the Inerwork team. Sources checked 26 November 2026. Inerwork baseline: v1.95.0. OpenAgents scope: openagents.org and the `openagents-org/openagents` repository, not a tested workspace. OpenAgents Inc. at openagents.com is a different company.

## At a glance

| Area | OpenAgents | Inerwork |
| --- | --- | --- |
| What it is | A shared workspace for people and agents from many runtimes | A platform where a business team builds, publishes and governs company agents |
| Licence | Apache-2.0; launcher MIT | Apache-2.0; see [bundled component licences](../licenses.md) |
| Where it runs | Hosted for free, or self-hosted | Your infrastructure |
| Agents | Connects about 27 coding and general agent CLIs with their own keys | Builds agents on 28 model providers; runs Claude Code and Codex locally in the [desktop app](../desktop.md#coding-agents-on-this-computer) and through the [coding agent](../reference/capabilities.md#coding-agent) |
| Collaboration | Threads with @agent mentions, a shared browser, issues, routines | [Projects](../projects.md) with shared files, instructions and chats; routines and tasks |
| Approvals | Choose who approves an agent's action | Approval per capability, tool and MCP connection, with an [approvals queue](../governance.md#approvals) |
| Spend control | Not described | A monthly budget per agent and per organization, checked before each model request |
| Sign-in and audit | Roles on self-hosted; SSO and audit not described | OIDC SSO, LDAP, Kerberos, six roles and a tamper-evident audit log |
| Knowledge | Not described | [Knowledge bases](../file-processing.md) with parsing and syncing connectors |
| Channels | Its own web, desktop and phone apps | Web chat, widget, hosted page, HTTP API, WebSocket, Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, email, iMessage, telephone calls; desktop and phone apps |

## Where Inerwork goes further

### Separate agents, each with an owner

OpenAgents brings existing agents into a shared room. Inerwork is where those agents come from: each has instructions, a model profile, capabilities, a [budget](../governance.md#budgets) and an owner, and is published in [versions](../concepts.md#version). Instead of one assistant that is expected to do everything, a company builds several narrow agents and can see which one did what.

### Governance a company review asks for

Inerwork checks spend [before each model request](../governance.md#enforcement-is-before-the-request), writes every action to a [tamper-evident audit log](../governance.md#audit), signs people in through [the company directory](../directory.md#signing-in-with-a-directory-account) and serves [many organizations](../concepts.md#organizations) from one deployment. OpenAgents does not describe budgets, audit or SSO.

### Knowledge, models and channels in one place

Inerwork agents answer from knowledge bases and reach people in Slack, Microsoft Teams, email, SMS, the phone and a website widget. OpenAgents agents bring their own keys and live in the OpenAgents apps.

## When OpenAgents is the better fit

- Your people already use many coding agents and want one shared room for them, with a shared browser.
- You want to coordinate agents rather than build and govern them.
- You need runtimes beyond the ones Inerwork supports locally.

## Better together

Inerwork is an [MCP server](../mcp.md#inerwork-as-an-mcp-server) and speaks [A2A](../channels.md#a2a), so a governed Inerwork agent can be reached from tools in another workspace while its budget, approvals and audit stay in Inerwork. Check what your OpenAgents setup can call before relying on it.

## Frequently asked questions

### Is OpenAgents an alternative to Inerwork?

Partly. Both are Apache-2.0 and self-hosted, with desktop and phone apps. OpenAgents is a collaboration layer for agents built elsewhere; Inerwork builds and governs the agents, with budgets, approvals, audit and directory sign-in.

### Can Inerwork run Claude Code or Codex?

Yes. The desktop app runs Claude Code, Codex and several other runtimes on your computer in an approved folder, and the coding agent capability hands software work to Claude Code or Codex in a sandbox.

## Related comparisons

[Inerwork vs OpenHuman](openhuman.md) · [Inerwork vs Claude Code](claude-code.md) · [Inerwork vs Codex](codex.md) · [All comparisons](comparison.md)

## Sources

- [OpenAgents](https://openagents.org): workspaces, threads, the shared browser, routines, approvals and apps.
- [`openagents-org/openagents`](https://github.com/openagents-org/openagents): licence, the launcher and supported runtimes.

---
name: agenticos-guide
description: Answer questions about Inerwork itself - what a feature is called, how it works, how to connect it to Claude Code or another tool, the API - from the product's own documentation, not from a web search.
category: documentation
---

# Inerwork, from its own documentation

A question about the platform you run in - a feature, a setting, an integration, the API, "can I use it from X" - is answered from Inerwork's documentation. Do not search the web for it: results about other products with similar names are wrong for this one, and the answer is already written down.

## Where the answer is

Read the file first when one is listed; it is the documentation page itself, bundled with this skill. Otherwise fetch the page from the documentation site with `web_fetch`.

| Question                                                                                       | Read                                                          |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| What a word in the console means, and its name in the API and spec                             | `docs/reference-glossary.md`                                  |
| What the platform can do, on one page                                                          | `docs/features.md`                                            |
| Agents, versions, specs, runs, capabilities - how the pieces fit                               | `docs/concepts.md`                                            |
| Connecting a tool through MCP; the server catalog; OAuth sign-in                               | `docs/mcp.md`                                                 |
| Native Google, Microsoft / Exchange Online, Slack, Odoo and IMAP accounts, tools and change feeds | `docs/integrations.md` |
| Using Inerwork from Claude Code, Codex, Cursor or Claude Desktop (Inerwork as an MCP server) | `docs/mcp.md`, section "Inerwork as an MCP server"           |
| Calling the HTTP API, API keys, streaming, errors                                              | `docs/api.md`                                                 |
| Ongoing work, shared files across chats, creating a project, an LLM wiki                       | `docs/projects.md`                                            |
| Roles, scopes, sharing an agent                                                                | https://inerwork-docs.vercel.app/permissions/            |
| Budgets, approvals, alerts, the audit log                                                      | https://inerwork-docs.vercel.app/governance/             |
| Slack, Telegram, Mattermost, the website widget                                                | https://inerwork-docs.vercel.app/channels/               |
| Models, providers, fallbacks, cost                                                             | https://inerwork-docs.vercel.app/models/                 |
| Skills, built-in updates and how they differ from knowledge                                     | `docs/skills.md`                                            |
| Standing Context, inject versus link, and binding to an agent                                  | `docs/context.md`                                           |
| Knowledge bases: uploading, parsing, retrieval                                                 | https://inerwork-docs.vercel.app/file-processing/        |
| Every capability and its settings                                                              | https://inerwork-docs.vercel.app/reference/capabilities/ |
| Credentials and the vault                                                                      | https://inerwork-docs.vercel.app/secrets/                |
| Desktop app, local folders, local browser/models/MCP, permissions and local instances          | `docs/desktop.md`                                             |
| Mobile app, connecting, sharing, notifications and device limitations                          | `docs/mobile.md`                                              |
| The sandbox: server versus local execution, files and browsers                                 | `docs/sandbox.md`                                             |
| Published pages and public links                                                               | https://inerwork-docs.vercel.app/artifacts/              |
| Groups and departments                                                                         | https://inerwork-docs.vercel.app/departments/            |
| Installing and deploying                                                                       | https://inerwork-docs.vercel.app/deploy/                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Improving an agent: the Improve wizard, its steps, attempts, held-out questions, accepting and publishing | `docs/authoring.md`                                           |
| Eval runs: estimates, baselines, confirmed and unconfirmed changes, suites and their thresholds           | `docs/evals.md`                                               |
| Test questions (datasets): cases, versions, grading, the held-out share                                   | `docs/datasets.md`                                            |
| Questions the knowledge base could not answer, grouped into topics, and drafting documents for them       | `docs/knowledge-gaps.md`                                      |
| Skills and how they differ from knowledge                                                                 | https://inerwork-docs.vercel.app/skills/                 |
| The sandbox: running code, files, browsers                                                                | https://inerwork-docs.vercel.app/sandbox/                |

For Google connection advice, read `docs/mcp.md` → "Choose MCP or built-in Google capabilities" and `docs/integrations.md`. Explain the native option when it covers the task, separate hosted MCP preview admission from OAuth verification, and inspect the agent’s actual bindings and accounts before promising access.

## How to answer

- Answer in the person's words, then the steps - the exact command, menu path or setting - quoted from the page rather than paraphrased.
- Where the page names a place in the console ("Settings → MCP clients"), send the person there: it shows values for their own deployment, such as its address, which the documentation can only write as a placeholder.
- Look at the person's own organization with your tools when the answer depends on it - whether a connection exists, what a key may do - instead of describing the general case.
- When neither the files nor the site answer the question, say so and say what you did find; do not fill the gap from another product's documentation.

For workflow construction, execution, triggers and API integration, read `docs/workflows.md`. For typed records, table schemas and Markdown notes, read `docs/virtual-tables.md`. Load workflow-builder and virtual-tables for the building procedure.

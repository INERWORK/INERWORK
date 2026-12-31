---
source_sha: "de74f6882184"
title: "Inerwork vs OpenCode"
seo_title: "Inerwork vs OpenCode: Open-Source-Agent-Tools im Vergleich"
description: "OpenCode ist ein MIT-Coding-Agent für einen Entwickler, Inerwork eine Apache-2.0-Plattform für KI-Agents im Unternehmen, mit Rollen, Budgets und Audit-Logs."
---

# Inerwork vs OpenCode { #inerwork-vs-opencode }

OpenCode ist ein Open-Source-Coding-Agent unter der MIT-Lizenz. Er läuft in einem Terminal, einer Desktop-App oder einer IDE und verbindet sich mit mehr als 75 Modell-Providern. Er ist eine starke Wahl für einen Entwickler, der seinen eigenen Agent in seinem eigenen Repository möchte. Inerwork ist ebenfalls Open Source und für eine andere Aufgabe gebaut: viele Agents, viele Benutzer, ein kontrolliertes Deployment.

Verantwortlich: das Inerwork-Team. Quellen geprüft am 21. Oktober 2026. Inerwork-Stand: v1.10.0. OpenCode-Umfang: die Dokumentation auf opencode.ai, einschließlich der Console-Seiten von OpenCode 2 unter `/v2/`, und das Repository `anomalyco/opencode` in v1.19.3 der 1.x-Linie, kein getesteter Enterprise-Rollout.

Die Inerwork-Funktionsangaben wurden am 27. November 2026 anhand von v1.95.0 aktualisiert. Das Prüfdatum der Anbieterquellen oben bleibt unverändert; dies ist keine neue Preisprüfung.

## Auf einen Blick { #at-a-glance }

| Bereich | OpenCode | Inerwork |
| --- | --- | --- |
| Für wen | Ein Entwickler, in einem Repository | Eine Organisation: Fachabteilungen, Endbenutzer und Entwickler |
| Wo es läuft | Der Rechner des Entwicklers; `opencode serve` für einen lokalen HTTP-Server | Ein gemeinsamer Dienst auf Ihrer Infrastruktur |
| Quellcode | MIT | Apache-2.0 |
| Modelle | 75+ Provider über Models.dev, einschließlich lokaler | 28 Provider, einschließlich lokaler |
| Benutzer und Zugriff | Ein Benutzer; Console-Workspaces haben Owner, Admins und Mitglieder | Organisationen, sechs Rollen, 33 Berechtigungen, Grants pro Ressource |
| Freigaben | `allow`, `ask` oder `deny` pro Werkzeug, an der Tastatur beantwortet | Eine Person mit `approvals:decide`, aus einer gemeinsamen Warteschlange |
| Ausgabenkontrolle | Monatliche Budgets für einen Console-Workspace und jedes Mitglied | Ein Budget pro Agent und pro Organisation, geprüft vor jeder Modellanfrage |
| Audit | Nicht dokumentiert | Audit-Log mit Manipulationsnachweis |
| Preise | Kostenlos; optional Console-Credits mit nutzungsbasierter Abrechnung, Go für 10 $ oder Go Plus für 40 $ im Monat; Enterprise pro Platz | Keine Lizenzgebühr; Modellnutzung und Infrastruktur |

## Wo Inerwork weiter geht { #where-inerwork-goes-further }

### Für viele Menschen gebaut, nicht für einen { #built-for-many-people-not-one }

OpenCode speichert Provider-Schlüssel in einer Datei auf dem Rechner des Entwicklers und hat im Open-Source-Werkzeug kein Benutzer- oder Rollenmodell. Inerwork hat [Organisationen](../concepts.md#organizations), [Rollen und Grants](../permissions.md#layer-3-visibility-and-grants) und [Anmeldung über ein Verzeichnis](../directory.md#signing-in-with-a-directory-account). Schlüssel liegen in einem [pro Organisation versiegelten Vault](../secrets.md#envelope-encryption) und werden von keinem Endpunkt zurückgegeben.

### Agents, die Endbenutzer bedienen { #agents-that-serve-end-users }

Die Oberflächen von OpenCode sind für den Entwickler: TUI, Desktop, IDE und ein lokaler Server. Ein Inerwork-Agent antwortet Menschen, die nie etwas installieren, über ein [Widget](../channels.md#the-website-widget), eine [gehostete Seite](../channels.md#a-hosted-page), [Slack, Telegram oder Mattermost](../channels.md#slack) oder die [HTTP-API](../channels.md#the-public-api).

### Governance, auf dem Server erfasst { #governance-recorded-on-the-server }

Die Berechtigungen von OpenCode schützen den Rechner des Entwicklers. Inerwork erfasst jeden Run mit Version, Oberfläche, Kosten und Status in der [Run-Historie](../governance.md#what-run-history-shows). [Budgets](../governance.md#enforcement-is-before-the-request) stoppen einen Agent vor der nächsten Modellanfrage, und das [Audit-Log](../governance.md#audit) erfasst, wer was geändert hat.

### Wissen über das Repository hinaus { #knowledge-beyond-the-repository }

OpenCode liest das Repository und das, was MCP-Server zurückgeben. Inerwork hält Unternehmensdokumente in [Sammlungen](../file-processing.md#rag-document-ingestion) mit Parsing pro Sammlung und Synchronisierung aus Drive, S3, SharePoint, Websites und git.

## Wann OpenCode das richtige Werkzeug ist { #when-opencode-is-the-right-tool }

- Ein Entwickler möchte einen Open-Source-Coding-Agent mit freier Wahl des Providers.
- Die Arbeit findet in einem Repository statt, und die Person an der Tastatur entscheidet.
- Sie möchten, dass der Agent vollständig auf dem eigenen Rechner des Entwicklers läuft.

## Beides zusammen nutzen { #use-them-together }

Ein Entwickler kann OpenCode mit jedem Modell nutzen, um eine neue [Capability](../howto/add-capability.md) für Inerwork zu schreiben. Nach dem Merge schalten Fachabteilungen sie in ihren Agents ein.

## Auf einer Aufgabe ausprobieren { #try-it-on-one-task }

Beantworten Sie die Frage aus dem [gemeinsamen Handbuch](../howto/first-document-agent.md) in beiden. Übergeben Sie das Ergebnis dann an fünf Kollegen und prüfen Sie, wer eine Rückfrage stellen kann, was sie kostet und welcher Nachweis bleibt. Erfassen Sie das Ergebnis mit der [Vergleichsmethode](comparison.md#a-shared-trial).

## Häufig gestellte Fragen { #frequently-asked-questions }

### Ist Inerwork eine Alternative zu OpenCode? { #is-inerwork-an-alternative-to-opencode }

Nicht für das Programmieren in einem Repository. OpenCode ist ein Coding-Agent für einen Entwickler. Inerwork ist eine Plattform für viele Agents und viele Benutzer, mit Rollen, Budgets und Audit-Logs.

### Sind OpenCode und Inerwork beide Open Source? { #are-opencode-and-inerwork-both-open-source }

Ja. OpenCode steht unter MIT und Inerwork unter Apache-2.0, und beide können lokale Modelle nutzen.

### Lassen sich Inerwork-Agents mit Menschen teilen, die nicht programmieren? { #can-inerwork-agents-be-shared-with-people-who-do-not-code }

Ja. Sie antworten über ein Widget, eine gehostete Seite, Slack, Microsoft Teams, Telegram, Mattermost, E-Mail oder die HTTP-API, ohne dass etwas installiert werden muss.

### Kann OpenCode beim Bauen von Inerwork-Capabilities helfen? { #can-opencode-help-build-inerwork-capabilities }

Ja. Eine Capability ist typisiertes Python im Repository, und OpenCode kann mit jedem Modell helfen, sie zu schreiben und zu testen.

## Verwandte Vergleiche { #related-comparisons }

[Inerwork vs Claude Code](claude-code.md) · [Inerwork vs OpenAI Codex](codex.md) · [Inerwork vs n8n](n8n.md) · [Alle Vergleiche](comparison.md)

## Quellen { #sources }

- [OpenCode](https://opencode.ai): Positionierung und Oberflächen.
- [Repository](https://github.com/anomalyco/opencode): die MIT-Lizenz und Releases.
- [Provider](https://opencode.ai/docs/providers/): 75+ Provider und lokale Modelle.
- [Berechtigungen](https://opencode.ai/docs/permissions/): `allow`, `ask` und `deny`.
- [Console models](https://opencode.ai/v2/docs/console/models/), [Go](https://opencode.ai/v2/docs/console/go/) und [Enterprise](https://opencode.ai/docs/enterprise/): Workspaces, Budgets, kostenpflichtige Tarife und Enterprise pro Platz.

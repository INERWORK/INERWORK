---
title: "Inerwork vs Mistral AI Studio"
seo_title: "Inerwork vs Mistral AI Studio und Le Chat Enterprise"
description: "Le Chat Enterprise und AI Studio von Mistral im Vergleich mit Inerwork: Souveränität über einen Modellanbieter oder eine Apache-2.0-Plattform mit jedem Modell."
source_sha: "853311fbd02a"
---

# Inerwork vs Mistral AI Studio { #inerwork-vs-mistral-ai-studio }

Mistral verkauft ein Paket aus Modellen und Plattform: Le Chat Enterprise als Unternehmensassistent, No-Code-Agents und AI Studio zum Bauen und Betreiben von KI-Anwendungen, in der Cloud, serverless oder selbst gehostet. Seine Marke steht für europäische Souveränität. Inerwork ergänzt eine andere Art von Souveränität: Die Plattform ist Open Source, und die Wahl des Modells bleibt bei Ihnen, Mistrals Modelle eingeschlossen.

Verantwortlich: das Inerwork-Team. Quellen geprüft am 26. November 2026. Inerwork-Basis: v1.95.0. Umfang bei Mistral: die Produktseiten von AI Studio und Le Chat Enterprise sowie die Studio-Dokumentation zu Governance und Freigaben, keine getestete Bereitstellung. Preise sind nicht veröffentlicht.

## Auf einen Blick { #at-a-glance }

| Bereich | Le Chat Enterprise und AI Studio | Inerwork |
| --- | --- | --- |
| Was es ist | Ein Unternehmensassistent, No-Code-Agents und eine Plattform für KI-Anwendungen | Eine Plattform für Unternehmens-Agents, Workflows, Apps und Tabellen, die Sie selbst betreiben |
| Lizenz | Proprietäre Plattform; Open-Weight-Modelle verfügbar | Apache-2.0; siehe [Lizenzen der enthaltenen Komponenten](../licenses.md) |
| Wo es läuft | Mistral-Cloud, serverless oder selbst gehostete Editionen | Ihre Infrastruktur |
| Modelle | Vor allem Mistrals | 28 Provider, Mistral eingeschlossen, und lokale Modelle |
| Ausgabenkontrolle | Ein monatliches Ausgabenlimit pro Workspace | Ein monatliches Budget pro Agent und pro Organisation, geprüft vor jeder Modellanfrage |
| Freigaben und Audit | Allow, Ask oder Deny pro Werkzeug und Argument, beantwortet von einer Person; Audit-Logs in Enterprise-Plänen | Freigaben pro Capability, Werkzeug und MCP-Verbindung; Audit-Log mit Manipulationsnachweis |
| Kanäle | Le-Chat-Apps und Integrationen | Web-Chat, Widget, gehostete Seite, HTTP-API, WebSocket, Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, E-Mail, iMessage, Telefonanrufe |
| Preise | Über den Vertrieb | Keine Lizenzgebühr; Modellnutzung zu den Preisen Ihres Providers |

## Wo Inerwork weiter geht { #where-inerwork-goes-further }

### Souveränität schließt die Wahl des Modells ein { #sovereignty-includes-the-choice-of-model }

Bei Mistral kommen Plattform und Modelle von einem Anbieter. Inerwork führt Agents auf [28 Providern](../models.md#providers) aus, darunter Mistral und auf Ihrer eigenen Hardware betriebene Open-Weight-Modelle, hinter einem [Modellprofil](../models.md#a-model-profile) mit [Fallbacks](../models.md#fallbacks). Ein Modellwechsel ändert ein Profil, nicht jeden Agent. Siehe [Modelle auswählen](../choosing-models.md).

### Die Plattform selbst ist offen { #the-platform-itself-is-open }

Mistrals offene Gewichte machen seine Plattform nicht offen. Jeder Teil von Inerwork steht unter Apache-2.0: Sie können lesen, was jede Kontrolle tut, sie ändern und für andere betreiben.

### Öffentlich beschriebene Governance { #governance-described-in-public }

Mistral dokumentiert ein monatliches Ausgabenlimit pro Workspace, Freigaberichtlinien pro Werkzeug und Audit-Logs in Enterprise-Plänen. Inerwork ergänzt ein [Budget pro Agent](../governance.md#budgets), geprüft vor jeder Modellanfrage, eine [Freigabewarteschlange](../governance.md#approvals) für die Personen Ihrer Wahl und das [Audit-Log](../governance.md#audit) in jeder Bereitstellung, und dokumentiert seine [Berechtigungen](../permissions.md) vollständig.

## Wann Mistral besser passt { #when-mistral-is-the-better-fit }

- Sie wollen, dass ein europäischer Anbieter Modelle und Plattform liefert, mit einem einzigen Vertrag.
- Mistrals Modelle sind Ihr Standard, und sein Assistent deckt ab, was Mitarbeiter brauchen.
- Sie bevorzugen, dass der Anbieter die Plattform betreibt.

## Beides nutzen { #use-both }

Mistral-Modelle funktionieren in Inerwork wie jeder andere Provider. Ein übliches Setup nutzt Mistral-Modelle für die meisten Agents und leitet einige an einen anderen Provider, wo er besser abschneidet, mit Budget und Freigaben jedes Agents an einem Ort.

## Häufig gestellte Fragen { #frequently-asked-questions }

### Kann Inerwork Mistral-Modelle nutzen? { #can-inerwork-use-mistral-models }

Ja. Mistral ist einer der unterstützten Provider, und selbst gehostete Open-Weight-Modelle funktionieren über einen eigenen Endpunkt im Modellprofil.

### Was ist souveräner? { #which-is-more-sovereign }

Beide können auf Ihrer Infrastruktur laufen. Inerwork ergänzt eine Open-Source-Plattform und freie Modellwahl; Mistral bietet einen europäischen Anbieter für Modelle und Plattform.

## Verwandte Vergleiche { #related-comparisons }

[Inerwork vs deepset](deepset.md) · [Inerwork vs Langdock](langdock.md) · [Alle Vergleiche](comparison.md)

## Quellen { #sources }

- [Mistral AI Studio](https://mistral.ai/products/ai-studio): die Plattform und ihre Bereitstellungsoptionen.
- [Le Chat Enterprise](https://mistral.ai/products/le-chat): der Unternehmensassistent und seine Agents.
- [Studio-Governance](https://docs.mistral.ai/studio/governance): Ausgabenlimits pro Workspace und Audit-Logs in Enterprise.
- [Agent-Freigaben](https://docs.mistral.ai/studio/agents/learn/agent/approvals): Allow, Ask oder Deny pro Werkzeug.

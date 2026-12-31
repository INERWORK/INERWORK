---
title: "Inerwork vs Microsoft Agent 365"
seo_title: "Inerwork vs Microsoft Agent 365: Agents selbst steuern"
description: "Agent 365 ist die Steuerungsebene von Microsoft für Agents in Microsoft 365. Vergleichen Sie Inerwork: Agents auf Ihren Servern bauen, betreiben und steuern."
source_sha: "4a22f9a3a3ef"
---

# Inerwork vs Microsoft Agent 365 { #inerwork-vs-microsoft-agent-365 }

Microsoft Agent 365 ist eine Steuerungsebene für die Agents eines Unternehmens - die von Microsoft, die in Copilot Studio gebauten und einige anderer Anbieter - mit Richtlinien, Sicherheit und Lebenszyklusverwaltung in Entra und Purview. Inerwork ist der Ort, an dem Agents gebaut und gesteuert werden: eine selbst gehostete Schicht mit Builder, Laufzeit, Berechtigungen, Budgets und Audit-Log an einem Ort.

Wenn Ihr Unternehmen auf Microsoft 365 läuft und die vorhandenen Agents erfassen und überwachen möchte, passt Agent 365 in diese Umgebung. Wenn Sie die Agents selbst und die Regeln darüber auf einer Infrastruktur unter Ihrer Kontrolle und mit jedem Modell möchten, erledigt Inerwork beides an einem Ort.

Gepflegt vom Inerwork-Team. Quellen geprüft am 21. Oktober 2026. Inerwork-Basisversion: v1.10.0. Umfang Agent 365: die allgemeine Verfügbarkeit von Microsoft um den 1. Mai 2026 laut Presseberichten, kein getesteter Tenant. Zum Bauen von Agents im Microsoft-Stack siehe [Inerwork vs Copilot Studio](copilot-studio.md).

Die Inerwork-Funktionsangaben wurden am 27. November 2026 anhand von v1.95.0 aktualisiert. Das Prüfdatum der Anbieterquellen oben bleibt unverändert; dies ist keine neue Preisprüfung.

## Auf einen Blick { #at-a-glance }

| Bereich | Microsoft Agent 365 | Inerwork |
| --- | --- | --- |
| Was Sie bekommen | Eine Steuerungsebene über anderswo gebaute Agents | Builder, Laufzeit und Steuerung in einer Schicht |
| Wo es läuft | Die Cloud von Microsoft | Ihre Infrastruktur, mit Docker Compose |
| Quellcode | Proprietär | Apache-2.0 |
| Identität | Microsoft Entra ID | OIDC-Single-Sign-on, LDAP und Kerberos, einschließlich Entra ID |
| Richtlinien und Audit | Purview, Schutz vor Datenverlust, Lebenszyklus | Rollen und Grants pro Ressource, Freigaben, Budgets vor jeder Modellanfrage, ein manipulationssicheres Audit-Log |
| Modelle | Über die Agents, die es steuert | 28 Provider, darunter lokale Modelle |
| Preise | Microsoft-365-Lizenzen | Keine Lizenzgebühr; Sie bezahlen Modell-Provider und Infrastruktur |

## Wo Inerwork weiter geht { #where-inerwork-goes-further }

### Steuerung dort, wo der Agent läuft { #governance-where-the-agent-runs }

Eine Steuerungsebene beobachtet Agents, die anderswo laufen. Inerwork [prüft das Budget](../governance.md#enforcement-is-before-the-request) und [die Freigabe](../governance.md#approvals) im selben Prozess, der das Modell und das Werkzeug aufruft, sodass eine Regel in dem Moment durchgesetzt wird, in dem sie zählt, statt hinterher gemeldet zu werden.

### Außerhalb der Cloud eines Anbieters { #outside-one-vendors-cloud }

Agent 365 lebt in der Cloud und den Lizenzen von Microsoft. Inerwork läuft [dort, wo Sie es betreiben](../deploy.md), meldet über Ihr [Verzeichnis](../directory.md#signing-in-with-a-directory-account) an - Entra ID eingeschlossen - und arbeitet mit [jedem der 28 Modell-Provider](../models.md#providers).

### Offen zum Lesen und Erweitern { #open-to-read-and-extend }

Inerwork steht unter Apache-2.0. Ein Prüfer kann nachlesen, wie eine Regel durchgesetzt wird, und ein Entwickler kann [eine Capability hinzufügen](../howto/add-capability.md), in typisiertem Python.

## Wann Agent 365 genügt { #when-agent-365-is-enough }

- Ihr Unternehmen standardisiert auf Microsoft 365, und Ihre Agents entstehen in Copilot Studio oder in Microsoft-Produkten.
- Sie brauchen ein Verzeichnis aller Agents über Microsoft-Werkzeuge hinweg mit den Richtlinien von Purview.
- Ihre Agents müssen innerhalb von Microsoft 365 mit Entra und Purview gesteuert werden. Inerwork antwortet in [Microsoft Teams](../channels.md#microsoft-teams), steuert seine Agents aber in seiner eigenen Konsole und seinem eigenen Audit-Log.

## Häufig gestellte Fragen { #frequently-asked-questions }

### Ist Inerwork eine Alternative zu Microsoft Agent 365? { #is-inerwork-an-alternative-to-microsoft-agent-365 }

Für ein Unternehmen, das seine Agents an einem Ort unter eigener Kontrolle bauen, betreiben und steuern möchte, ja. Agent 365 steuert Agents in der Microsoft-Umgebung; Inerwork ist die Schicht, die sie baut und betreibt, mit den Regeln am selben Ort.

### Kann sich Inerwork mit Microsoft Entra ID anmelden? { #can-inerwork-sign-in-with-microsoft-entra-id }

Ja. Inerwork meldet über OIDC an, und Entra ID ist ein OIDC-Provider; Verzeichnisgruppen werden Rollen zugeordnet.

## Verwandte Vergleiche { #related-comparisons }

[Inerwork vs Copilot Studio](copilot-studio.md) · [Inerwork vs OpenAI Frontier](openai-frontier.md) · [Inerwork vs Gemini Enterprise](gemini-enterprise.md) · [Alle Vergleiche](comparison.md)

## Quellen { #sources }

- [Help Net Security: Copilot Studio security and governance updates](https://www.helpnetsecurity.com/2026/05/14/copilot-studio-security-governance-updates/): Agent 365 als Steuerungsebene, Richtlinien, Sicherheit und Lebenszyklus.

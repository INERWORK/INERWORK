---
title: "Inerwork vs OpenHuman"
seo_title: "Inerwork vs OpenHuman: osobisty harness czy platforma firmy"
description: "Porównaj OpenHuman i Inerwork: szybki osobisty harness agentów na GPL-3.0 a platforma agentów firmy na Apache-2.0 z budżetami, rolami i audytem."
source_sha: "82826bdfd946"
---

# Inerwork vs OpenHuman { #inerwork-vs-openhuman }

OpenHuman od Tiny Humans przedstawia się jako najszybszy i najtańszy harness agentów open source: aplikacja desktop i biblioteka w Rust i Tauri z pamięcią, głosem, sterowaniem przeglądarką i pulpitem, trwałymi grafami workflow z zatwierdzeniami, 14 kanałami i 26 providerami plus modelami lokalnymi. Publikuje wyniki benchmarków na poparcie tej tezy. Inerwork jest zbudowany dla organizacji, a nie jednej osoby: wielu agentów z właścicielami, rolami, budżetami i logiem audytowym.

Utrzymuje zespół Inerwork. Źródła sprawdzono 26 listopada 2026. Wersja bazowa Inerwork: v1.95.0. Zakres OpenHuman: repozytorium `tinyhumansai/openhuman`, jego README i opublikowane repozytorium benchmarków, a nie przetestowana instalacja. OpenHuman opisuje się jako wczesna beta.

## W skrócie { #at-a-glance }

| Obszar | OpenHuman | Inerwork |
| --- | --- | --- |
| Czym jest | Osobisty i deweloperski harness agentów, aplikacja desktop i biblioteka w Rust | Platforma, w której zespół biznesowy buduje, publikuje i nadzoruje agentów firmy |
| Licencja | GPL-3.0 | Apache-2.0; zobacz [licencje dołączonych komponentów](../licenses.md) |
| Gdzie działa | Desktop, terminal albo serwer headless | Twoja infrastruktura; łączą się z nią aplikacje [desktop](../desktop.md) i [na telefon](../mobile.md) |
| Modele | 26 providerów z własnymi kluczami plus Ollama, LM Studio i MLX, z routingiem | 28 providerów, w tym lokalni, z [fallbackami](../models.md#fallbacks) |
| Kontrola wydatków | Śledzony koszt każdego wywołania | Miesięczny budżet per agent i per organizacja, egzekwowany przed każdym wywołaniem modelu |
| Zatwierdzenia | Potwierdza użytkownik, w grafach workflow | Zatwierdzenie per capability, narzędzie i połączenie MCP, decydują osoby, które wybierzesz |
| Organizacja | Jedna osoba; tenanci, role ani SSO nieopisane | Wiele organizacji, sześć ról, granty per zasób, OIDC SSO, LDAP i Kerberos |
| Audyt | Dzienniki runów do odtworzenia | Log audytowy wykrywający manipulacje, z eksportem CSV i JSONL |
| Budowanie agentów | Konfiguracja i kod | [Builder](../features.md) w przeglądarce dla zespołów biznesowych, wersje i środowiska |
| Workflow | Trwałe grafy z zatwierdzeniami | Wizualny canvas [workflow](../workflows.md) z typowanymi krokami, gałęziami, pętlami i zatwierdzeniami |

## Gdzie Inerwork idzie dalej { #where-inerwork-goes-further }

### Zbudowany dla organizacji, nie jednej osoby { #built-for-an-organization-not-one-person }

OpenHuman działa jako harness jednej osoby. Inerwork loguje ludzi przez [katalog firmy](../directory.md#signing-in-with-a-directory-account), daje im [role i granty per zasób](../permissions.md#layer-3-visibility-and-grants) i izoluje [organizacje](../concepts.md#organizations) w jednym wdrożeniu. Agent należy do firmy, a nie do tego, kto go zainstalował.

### Wielu wąskich agentów zamiast jednego od wszystkiego { #many-narrow-agents-instead-of-one-that-does-everything }

W Inerwork każdy agent ma cel, własne instrukcje, capabilities i [budżet](../governance.md#budgets) oraz opublikowaną [wersję](../concepts.md#version). Widzisz, który agent działał, ile kosztował i co zmienił, i możesz wymienić jednego, nie ruszając pozostałych.

### Budżet, który zatrzymuje, a nie tylko liczy { #a-budget-that-stops-not-only-a-counter }

OpenHuman raportuje koszt każdego wywołania. Inerwork odmawia kolejnego wywołania modelu, gdy agent osiągnie swój budżet albo limit organizacji, a [praca delegowana](../governance.md#delegation-spends-the-parents-budget) idzie z budżetu agenta nadrzędnego.

### Licencja, na której zbudujesz produkt { #a-licence-you-can-build-a-product-on }

GPL-3.0 wymaga, by rozpowszechniane dzieła zależne były wydawane na tej samej licencji. Apache-2.0 nie ma takiego warunku, więc Inerwork można wbudować w zamknięty produkt albo oferować jako usługę.

## Kiedy OpenHuman pasuje lepiej { #when-openhuman-is-the-better-fit }

- Jedna osoba albo programista chce najszybszego lokalnego harnessu, ze sterowaniem pulpitem i wieloma integracjami przez Composio.
- Surowa wydajność na małym serwerze liczy się bardziej niż role, budżety i audyt.
- GPL-3.0 pasuje do sposobu, w jaki będziesz rozpowszechniać swoje zmiany.

## Porównaj zmianę, nie tylko odpowiedź { #compare-a-change-not-only-an-answer }

Benchmarki mierzą harness na zadaniach programistycznych. Do użytku w firmie zmierz coś innego: dodaj drugą osobę z inną rolą, daj agentowi budżet kilku centów i przekrocz go, a do wywołania narzędzia wymagaj zatwierdzenia przez kogoś innego. Zapisz, na co każdy produkt pozwala, czego odmawia i co loguje, według [metody porównania](comparison.md#a-shared-trial).

## Najczęściej zadawane pytania { #frequently-asked-questions }

### Czy OpenHuman to alternatywa dla Inerwork? { #is-openhuman-an-alternative-to-inerwork }

Dla agentów jednej osoby może nią być. Dla firmy Inerwork dodaje to, czego OpenHuman nie opisuje: tenantów, role, logowanie przez katalog, budżet egzekwowany przed każdym wywołaniem modelu, zatwierdzenia przez kogoś innego i log audytowy dla całej organizacji.

### Czy Inerwork też uruchamia modele lokalne? { #can-inerwork-run-local-models-too }

Tak. Inerwork działa z lokalnymi modelami czatu, lokalnymi embeddingami i lokalnym parsowaniem, a aplikacja desktop może używać lokalnych modeli i serwerów MCP na Twoim komputerze.

## Powiązane porównania { #related-comparisons }

[Inerwork vs OpenAgents](openagents.md) · [Inerwork vs OpenClaw](openclaw.md) · [Wszystkie porównania](comparison.md)

## Źródła { #sources }

- [`tinyhumansai/openhuman`](https://github.com/tinyhumansai/openhuman): funkcje, kanały, providerzy, licencja i status wydania.
- [Benchmarki OpenHuman](https://github.com/tinyhumansai/openhuman-benchmarks): opublikowane porównanie harnessów.

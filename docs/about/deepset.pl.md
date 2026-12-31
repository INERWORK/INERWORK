---
title: "Inerwork vs deepset"
seo_title: "Inerwork vs deepset Haystack Enterprise Platform"
description: "Porównaj Haystack Enterprise Platform od deepset z Inerwork: suwerenne pipeline'y AI z referencjami w sektorze publicznym a otwarta platforma agentów firmy."
source_sha: "0ac9df43090b"
---

# Inerwork vs deepset { #inerwork-vs-deepset }

Haystack Enterprise Platform od deepset, wcześniej deepset AI Platform, nazywa się „platformą dla suwerennej AI”. Buduje, uruchamia i nadzoruje agentów i pipeline'y na frameworku open source Haystack, w chmurze, self-hosted albo w sieci odizolowanej, a od października 2026 także na STACKIT. Napędza AI@EC, platformę AI Komisji Europejskiej. Inerwork to alternatywa open source, w której na Apache-2.0 jest cała aplikacja, a nie tylko framework, i w której agenci docierają do pracowników w ich własnych kanałach.

Utrzymuje zespół Inerwork. Źródła sprawdzono 26 listopada 2026. Wersja bazowa Inerwork: v1.95.0. Zakres deepset: strona produktu, case study Komisji Europejskiej i ogłoszenia partnerów, a nie przetestowane wdrożenie. Cennik nie jest publikowany.

## W skrócie { #at-a-glance }

| Obszar | deepset Haystack Enterprise Platform | Inerwork |
| --- | --- | --- |
| Czym jest | Platforma do budowania, uruchamiania i nadzorowania agentów i pipeline'ów Haystack | Platforma dla agentów firmy, workflow, aplikacji i tabel |
| Licencja | Własnościowa platforma; framework Haystack na Apache-2.0 | Apache-2.0 dla całej aplikacji; zobacz [licencje dołączonych komponentów](../licenses.md) |
| Gdzie działa | Chmura, self-hosted albo sieć odizolowana; na STACKIT od 15 października 2026 | Twoja infrastruktura, także odizolowana od sieci |
| Modele | Dowolne | 28 providerów, w tym lokalni |
| Budowanie | Wizualny builder pipeline'ów dla programistów i zespołów AI | Builder dla zespołów biznesowych; wizualny canvas [workflow](../workflows.md); capabilities w Pythonie |
| Ewaluacje | Tak | [Ewaluacje](../evals.md) i suite'y na wersjonowanych datasetach |
| Governance | Kontrola dostępu i obserwowalność | Budżety per agent sprawdzane przed każdym wywołaniem modelu, zatwierdzenia, audyt wykrywający manipulacje, sześć ról i granty |
| Tenanci | Nieopisani | Wiele organizacji w jednym wdrożeniu |
| Kanały | Aplikacje i API zbudowane na platformie | Czat webowy, widget, hostowana strona, HTTP API, WebSocket, Slack, Microsoft Teams, Telegram, Mattermost, Discord, Matrix, SMS, e-mail, iMessage, połączenia telefoniczne; aplikacje desktop i na telefon |
| Referencje | Komisja Europejska (AI@EC); partnerzy Celonis, HPE, NTT DATA, Materna | Wcześniejszy etap: jeszcze bez porównywalnej referencji w sektorze publicznym |
| Cennik | Przez dział sprzedaży | Bez opłaty licencyjnej; użycie modeli po stawkach providera |

## Gdzie Inerwork idzie dalej { #where-inerwork-goes-further }

### Open source od dołu do góry { #open-source-all-the-way-up }

Haystack jest otwarty, ale zbudowana na nim platforma jest własnościowa. Inerwork publikuje całą aplikację na Apache-2.0: konsolę, governance, kanały i workery. Instytucja publiczna albo integrator może sprawdzić każdą kontrolę i dalej uruchamiać kod, jeśli relacja z dostawcą się skończy.

### Agenci w kanałach, których używają pracownicy { #agents-in-the-channels-employees-use }

deepset dostarcza pipeline'y i aplikacje. Opublikowany agent Inerwork odpowiada w [Slacku](../channels.md#slack), [Microsoft Teams](../channels.md#microsoft-teams), przez [e-mail](../channels.md#email), [SMS](../channels.md#sms), [połączenia telefoniczne](../voice.md#telephone-calls) i w [widgecie na stronie](../channels.md#the-website-widget), z aplikacjami [desktop](../desktop.md) i [na telefon](../mobile.md) do zatwierdzeń.

### Budżety i zatwierdzenia na każdym agencie { #budgets-and-approvals-on-every-agent }

Inerwork zatrzymuje kolejne wywołanie modelu agenta na jego [budżecie](../governance.md#enforcement-is-before-the-request), wstrzymuje wywołanie narzędzia, aż właściwa osoba je [zatwierdzi](../governance.md#approvals), i zapisuje oba zdarzenia w [logu audytowym](../governance.md#audit).

### Bez procesu sprzedaży na start { #no-sales-process-to-start }

Inerwork możesz zainstalować dziś z repozytorium i uruchomić pilotaż na własnym sprzęcie. deepset sprzedaje przez swój dział sprzedaży i partnerów.

## Kiedy deepset pasuje lepiej { #when-deepset-is-the-better-fit }

- Potrzebujesz dostawcy z referencjami w sektorze publicznym, takimi jak Komisja Europejska, albo gotowej obecności na STACKIT.
- Twój zespół buduje pipeline'y wyszukiwania w Haystacku i chce wokół nich zarządzanej platformy.
- Potrzebujesz już dziś sieci partnerów do projektów obronnych albo w sieciach odizolowanych.

## Najczęściej zadawane pytania { #frequently-asked-questions }

### Czy Inerwork to suwerenna platforma AI jak deepset? { #is-inerwork-a-sovereign-ai-platform-like-deepset }

Oba działają na Twojej infrastrukturze, także w sieci odizolowanej, z dowolnym modelem. W Inerwork na Apache-2.0 jest cała aplikacja, poza dołączonymi komponentami z własnymi licencjami, jak parser PDF na AGPL-3.0; w deepset otwarty jest framework Haystack, a platforma jest własnościowa.

### Czy Inerwork może działać na STACKIT albo innej europejskiej chmurze? { #can-inerwork-run-on-stackit-or-another-european-cloud }

Inerwork działa z Docker Compose albo swoim [Helm chartem](../kubernetes.md) na każdej infrastrukturze, która zapewnia zasoby z [przewodnika wdrożenia](../deploy.md). Zweryfikuj konkretnego dostawcę, zanim na nim polegniesz; zespół Inerwork nie udokumentował jeszcze wdrożenia na STACKIT.

## Powiązane porównania { #related-comparisons }

[Inerwork vs Mistral](mistral.md) · [Inerwork vs Langdock](langdock.md) · [Inerwork vs Dust](dust.md) · [Wszystkie porównania](comparison.md)

## Źródła { #sources }

- [Haystack Enterprise Platform](https://deepset.ai/products-and-services/deepset-ai-platform): opis produktu i opcje wdrożenia.
- [Komisja Europejska i deepset](https://deepset.ai/case-studies/european-commission-x-deepset-building-europes-sovereign-ai-platform): case study AI@EC.
- [Celonis i deepset](https://www.celonis.com/news/press/made-in-germany-celonis-and-deepset-build-sovereign-ai-platform-for-mission-critical-operations): partnerstwo przy suwerennej platformie.
- [Aktualności deepset](https://deepset.ai/news): dostępność na STACKIT od 15 października 2026 i partnerstwa z HPE, NTT DATA i Materna.
- [Introducing Haystack Enterprise Platform](https://www.deepset.ai/blog/introducing-haystack-enterprise-platform): zmiana nazwy z deepset AI Platform.
- [Haystack](https://github.com/deepset-ai/haystack): framework na Apache-2.0.

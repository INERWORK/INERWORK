---
title: "Inerwork vs stack DIY"
seo_title: "Inerwork vs stack DIY: Open WebUI, LiteLLM, Langfuse, n8n"
description: "Porównaj składanie Open WebUI, LiteLLM, Langfuse, n8n i Keycloak z uruchomieniem Inerwork: licencje, budżety per agent, zatwierdzenia, audyt i utrzymanie."
source_sha: "05d9469d25fe"
---

# Inerwork vs stack DIY { #inerwork-vs-a-diy-stack }

Wiele działów IT buduje firmowe AI ze znanych klocków open source: interfejsu czatu, takiego jak Open WebUI albo LibreChat, LiteLLM jako bramki z kluczami i budżetami, Langfuse do trace'ów i ewaluacji, n8n do workflow, Keycloak do single sign-on i pgvector albo Qdrant do wyszukiwania. Każdy klocek jest dojrzały, a całość na starcie nie kosztuje nic w licencjach. Ta strona porównuje taki zestaw z Inerwork, który łączy te same zadania w jednej aplikacji na Apache-2.0.

Utrzymuje zespół Inerwork. Źródła sprawdzono 26 listopada 2026. Wersja bazowa Inerwork: v1.95.0. Zakres: licencje i dokumentacja wymienionych klocków, a nie przetestowany zestaw. Twój własny stack może wyglądać inaczej.

## Co robi każdy klocek { #what-each-part-does }

| Zadanie | W stacku DIY | W Inerwork |
| --- | --- | --- |
| Czat dla pracowników | Open WebUI albo LibreChat | Czat webowy, aplikacje [desktop](../desktop.md) i [na telefon](../mobile.md) |
| Dostęp do modeli i klucze | LiteLLM: klucze wirtualne, zespoły, budżety per klucz, zespół i tag | [Profile modeli](../models.md#a-model-profile) na 28 providerach z [fallbackami](../models.md#fallbacks); proxy LiteLLM może być jednym z nich |
| Limity wydatków | Budżety LiteLLM per klucz albo zespół | Miesięczny budżet per agent i per organizacja, sprawdzany przed każdym wywołaniem modelu |
| Trace'y i ewaluacje | Langfuse | Historia runów, koszt i status; [ewaluacje](../evals.md); trace'y eksportowane do [Logfire](../configuration.md#observability-logfire); bez własnego dashboardu trace'ów |
| Workflow i kanały | Nody n8n | Wizualny canvas [workflow](../workflows.md) i [każda powierzchnia](../channels.md) od Slacka po telefon |
| Single sign-on | Keycloak przed każdym klockiem | Wbudowane OIDC SSO, LDAP i Kerberos; Keycloak nadal potrzebny do SAML |
| Wyszukiwanie | pgvector albo Qdrant plus własna ingestia | [Bazy wiedzy](../file-processing.md) z parsowaniem i synchronizowanymi konektorami |
| Zatwierdzenia | Budowane w każdym workflow osobno | Zatwierdzenie per capability, narzędzie i połączenie MCP, z kolejką |
| Audyt | Osobne logi w każdym klocku | Jeden log audytowy wykrywający manipulacje |
| Tenanci | Osobne instancje albo ręczne rozdzielenie | Wiele organizacji w jednym wdrożeniu |

## Gdzie Inerwork idzie dalej { #where-inerwork-goes-further }

### Agent, o którym wie cały stack { #an-agent-the-whole-stack-knows-about }

W stacku DIY żaden pojedynczy klocek nie wie, czym jest „agent od faktur”. Jego prompt siedzi w interfejsie czatu, klucz w LiteLLM, trace'y w Langfuse, a workflow w n8n. W Inerwork agent to jeden [wersjonowany spec](../concepts.md#version) z właścicielem, [środowiskami](../environments.md#what-an-environment-is), budżetem, zatwierdzeniami i [eksportem do YAML](../features.md#exportable-into-your-own-repository).

### Budżet, który wie, który agent go wydał { #a-budget-that-knows-which-agent-spent-it }

LiteLLM odrzuca żądania po wyczerpaniu budżetu klucza albo zespołu, ale nie wie, który agent, rozmowa albo narzędzie wywołało koszt. Budżet per agent oznacza osobny klucz na agenta i ręczne spinanie. Inerwork sprawdza [budżet](../governance.md#enforcement-is-before-the-request) każdego agenta przed każdym wywołaniem modelu i liczy [pracę delegowaną](../governance.md#delegation-spends-the-parents-budget) agentowi, który ją zlecił.

### Jeden model uprawnień i jeden log audytowy { #one-permission-model-and-one-audit-log }

Każdy klocek stacku DIY ma własnych użytkowników, role i logi, w najlepszym razie spięte przez single sign-on. Inerwork ma [sześć ról i granty per zasób](../permissions.md#layer-3-visibility-and-grants) oraz jeden [log audytowy wykrywający manipulacje](../governance.md#audit) dla każdego agenta, kanału i zatwierdzenia.

### Warunki licencji do sprawdzenia raz { #licence-terms-you-can-check-once }

Klocki mają różne warunki. n8n używa Sustainable Use License. Open WebUI zakazuje zmiany brandingu powyżej 50 użytkowników w 30 dni bez licencji enterprise. Single sign-on i audyt w LiteLLM i Langfuse są w ich katalogach enterprise. Inerwork jest na Apache-2.0. Zobacz [porównanie warunków licencji](licence-terms.md).

### Jedna aktualizacja zamiast sześciu { #one-upgrade-instead-of-six }

Pięć albo sześć systemów to pięć albo sześć cykli aktualizacji, biuletynów bezpieczeństwa i sprawdzeń zgodności. Inerwork to jedno wydanie z jednym [changelogiem](../release-notes.md).

## Kiedy stack DIY pasuje lepiej { #when-a-diy-stack-is-the-better-fit }

- Większość klocków już utrzymujesz i potrzebujesz tylko interfejsu czatu na wierzchu.
- Chcesz najlepszego w swojej klasie trace'owania w Langfuse i największej biblioteki nodów workflow w n8n, i masz ludzi, żeby to zintegrować.
- Twoim wymaganiem jest dostęp do modeli z budżetami per klucz, a nie agenci z właścicielami i zatwierdzeniami.

## Zostaw klocki, które już masz { #keep-parts-you-already-run }

Inerwork może stać obok istniejącego stacku. Proxy LiteLLM działa jako [provider modeli](../models.md#your-own-endpoint), n8n może wywoływać agentów Inerwork przez [HTTP API](../channels.md#the-public-api), a inne narzędzia docierają do nich przez [MCP](../mcp.md#inerwork-as-an-mcp-server). Sprawdź każdą integrację w pilotażu, zanim na niej polegniesz.

## Najczęściej zadawane pytania { #frequently-asked-questions }

### Czy Inerwork jest tańszy niż stack DIY? { #is-inerwork-cheaper-than-a-diy-stack }

Oba na starcie nic nie kosztują w licencjach. Różnica to utrzymanie: jedna aplikacja do aktualizowania i zabezpieczania zamiast pięciu albo sześciu i brak potrzeby planu enterprise dla single sign-on czy audytu.

### Czy Inerwork może używać naszej bramki LiteLLM? { #can-inerwork-use-our-litellm-gateway }

Tak. Profil modelu może wskazywać na proxy LiteLLM, więc klucze i routing Twojej bramki zostają na miejscu, a Inerwork dodaje budżety per agent, zatwierdzenia i audyt.

### Czy Inerwork zastępuje Langfuse? { #does-inerwork-replace-langfuse }

Nie w pełni. Inerwork zapisuje historię runów i koszt, uruchamia ewaluacje i eksportuje trace'y do Logfire, ale nie ma własnego dashboardu trace'ów.

## Powiązane porównania { #related-comparisons }

[Inerwork vs Open WebUI i LibreChat](open-webui-librechat.md) · [Inerwork vs n8n](n8n.md) · [Porównanie warunków licencji](licence-terms.md) · [Wszystkie porównania](comparison.md)

## Źródła { #sources }

- [Funkcje enterprise LiteLLM](https://docs.litellm.ai/docs/enterprise): które funkcje wymagają licencji enterprise.
- [Licencja Langfuse](https://github.com/langfuse/langfuse/blob/main/LICENSE): rdzeń MIT i katalogi `ee`.
- [Licencja Open WebUI](https://docs.openwebui.com/license): klauzula brandingu.
- [Sustainable Use License n8n](https://github.com/n8n-io/n8n/blob/master/LICENSE.md): warunki licencji.

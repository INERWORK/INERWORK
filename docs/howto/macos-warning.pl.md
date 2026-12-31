---
source_sha: "348b5bb3269a"
---

# Dlaczego macOS pokazuje ostrzeżenie { #why-macos-shows-a-warning }

Aplikacja na Maca otwiera się bez okna **Apple nie może zweryfikować tej aplikacji** tylko wtedy, gdy jest podpisana certyfikatem Developer ID i notaryzowana przez Apple. Notatki każdego [wydania](https://github.com/Forks-inc/agenticos/releases/latest) mówią, czy tak jest. Otwarcie aplikacji nie przyznaje jej dostępu do ekranu ani mikrofonu.

## Jeśli ostrzeżenie nadal się pojawia { #if-the-warning-still-appears }

Wydanie bez notaryzacji pokazuje ostrzeżenie przy pierwszym uruchomieniu. Przenieś aplikację do Applications, spróbuj otworzyć ją raz, a potem użyj **Ustawienia systemowe → Prywatność i ochrona → Otwórz mimo to**, jeżeli zezwala na to organizacja. Zobacz [instrukcję Apple](https://support.apple.com/pl-pl/102445). Nie wyłączaj globalnie Gatekeepera.

Notaryzowane wydanie, które nadal pokazuje ostrzeżenie, zmieniono po podpisaniu. Usuń je i pobierz ponownie ze strony wydań.

## Instalacja z wiersza poleceń { #install-from-the-command-line }

[Instalator projektu](https://github.com/Forks-inc/agenticos/blob/main/scripts/install_macos.sh) instaluje wydanie właściwe dla twojego Maca. Skrypt sprawdza checksumę i zapisany fingerprint wydawcy. Brak lub błędna odpowiedź pliku pin, niezgodny podpis albo checksuma zatrzymują instalację. Przed opublikowaniem checksumy Homebrew workflow wydania montuje oba obrazy Mac i weryfikuje każdą aplikację względem zapisanego fingerprintu wydawcy. Brak pinu, błędny podpis lub inny podpisujący zatrzymują publikację.

## Zachowaj uprawnienia po aktualizacji { #keep-permissions-across-updates }

Zgody na nagrywanie ekranu i mikrofon są związane z tożsamością podpisu aplikacji. Pierwsza aktualizacja z wydania samopodpisanego do notaryzowanego zmienia tę tożsamość, więc macOS poprosi o te uprawnienia jeszcze raz. Kolejne wydania używają tego samego certyfikatu i zachowują zgody. Włącz tylko potrzebne uprawnienia w konfiguracji aplikacji lub ustawieniach macOS.

## Skonfiguruj podpisywanie wydań { #configure-release-signing }

Maintainer zapisuje certyfikat Developer ID jako base64 P12 w `APPLE_CERTIFICATE`, a `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_TEAM_ID`, `APPLE_ID` i hasło aplikacji `APPLE_PASSWORD` jako secrets w `apps-release`, i ustawia zmienną repozytorium `AGENTICOS_MACOS_SIGNING_ENABLED=true`. Do repo trafia tylko publiczny fingerprint SHA-1 certyfikatu w `scripts/macos_signing_identity.txt`, nigdy P12 ani hasło. [Konfiguracja wydań desktopu](../desktop.md#installers-and-updates) wymienia wszystkie secrets.

Przy wyłączonej zmiennej wydania wracają do stałego, samopodpisanego certyfikatu tworzonego przez `scripts/create_macos_signing_cert.sh`. Takie wydania nie są notaryzowane, a pin musi wtedy wskazywać ten certyfikat.

---
source_sha: "348b5bb3269a"
---

# Warum macOS eine Warnung zeigt { #why-macos-shows-a-warning }

Eine Mac-App öffnet sich nur dann ohne den Dialog **Apple konnte diese App nicht überprüfen**, wenn sie mit einem Developer-ID-Zertifikat signiert und von Apple notarisiert ist. Die Notizen jedes [Releases](https://github.com/Forks-inc/agenticos/releases/latest) sagen, ob das der Fall ist. Das Öffnen der App gewährt ihr keinen Zugriff auf Bildschirm oder Mikrofon.

## Wenn die Warnung trotzdem erscheint { #if-the-warning-still-appears }

Ein nicht notarisiertes Release zeigt die Warnung beim ersten Start. Verschieben Sie die App nach „Programme“, öffnen Sie sie einmal und wählen Sie dann **Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen**, sofern Ihre Organisation das erlaubt. Folgen Sie [Apples Anleitung](https://support.apple.com/de-de/102445). Deaktivieren Sie Gatekeeper nicht global.

Zeigt ein notarisiertes Release die Warnung weiterhin, wurde es nach dem Signieren verändert. Löschen Sie es und laden Sie es erneut von der Release-Seite herunter.

## Installation über die Kommandozeile { #install-from-the-command-line }

Der [Projekt-Installer](https://github.com/Forks-inc/agenticos/blob/main/scripts/install_macos.sh) installiert das passende Release für Ihren Mac. Das Skript prüft die Prüfsumme des Releases und den hinterlegten Herausgeber-Fingerprint. Es bricht bei fehlender oder fehlerhafter Pin-Antwort, abweichender Signatur oder falscher Prüfsumme ab. Vor dem Veröffentlichen der Homebrew-Prüfsumme bindet der Release-Workflow beide Mac-Images ein und prüft jede App gegen den hinterlegten Herausgeber-Fingerprint. Ein fehlender Pin, eine ungültige Signatur oder ein anderer Signierer stoppt die Veröffentlichung.

## Berechtigungen über Updates behalten { #keep-permissions-across-updates }

Bildschirmaufnahme- und Mikrofonberechtigungen sind an die Signaturidentität der App gebunden. Das erste Update von einem selbstsignierten auf ein notarisiertes Release ändert diese Identität, deshalb fragt macOS einmal erneut nach diesen Berechtigungen. Spätere Releases behalten dasselbe Zertifikat und damit die Freigaben. Aktivieren Sie nur die Berechtigungen, die Sie in der Einrichtung der App oder den macOS-Einstellungen brauchen.

## Release-Signierung konfigurieren { #configure-release-signing }

Maintainer hinterlegen das Developer-ID-Zertifikat als base64-P12 in `APPLE_CERTIFICATE` sowie `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_TEAM_ID`, `APPLE_ID` und ein app-spezifisches `APPLE_PASSWORD` als Secrets in `apps-release` und setzen die Repository-Variable `AGENTICOS_MACOS_SIGNING_ENABLED=true`. Ins Repository kommt nur der öffentliche SHA-1-Fingerprint des Zertifikats in `scripts/macos_signing_identity.txt`, nie die P12-Datei oder ihr Passwort. Die [Desktop-Release-Konfiguration](../desktop.md#installers-and-updates) nennt alle Secrets.

Ist die Variable aus, fallen Releases auf das stabile selbstsignierte Zertifikat aus `scripts/create_macos_signing_cert.sh` zurück. Solche Releases sind nicht notarisiert, und der Pin muss dann dieses Zertifikat nennen.

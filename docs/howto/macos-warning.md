# Why macOS shows a warning

A Mac app opens without the **Apple could not verify this app** dialog only when it is signed with a Developer ID certificate and notarized by Apple. The notes of each [release](https://github.com/Forks-inc/agenticos/releases/latest) say whether it is. Opening the app does not grant it screen or microphone access.

## If the warning still appears

A release that is not notarized shows the warning on first launch. Move the app to Applications, try opening it once, then use **System Settings → Privacy & Security → Open Anyway** if your organization permits this. Follow [Apple's instructions](https://support.apple.com/en-us/102445). Do not disable Gatekeeper globally.

A notarized release that still shows the warning was changed after signing. Delete it and download it again from the releases page.

## Install from the command line

The [project installer](https://github.com/Forks-inc/agenticos/blob/main/scripts/install_macos.sh) installs the release for your Mac. The script checks the release checksum and the committed publisher fingerprint. It stops on a missing or malformed pin response, a signature mismatch or a failed checksum. Before publishing the Homebrew checksum, the release workflow mounts both Mac images and verifies each app against the committed publisher fingerprint. A missing pin, invalid signature or different signer stops publication.

## Keep permissions across updates

Screen Recording and Microphone permissions are tied to the app's signing identity. The first update from a self-signed release to a notarized one changes that identity, so macOS asks for these permissions once more. Later releases keep the same certificate and the grants with it. Enable only the permissions you need in the app's setup or macOS settings.

## Configure release signing

Maintainers store the Developer ID certificate as base64 P12 in `APPLE_CERTIFICATE`, with `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_TEAM_ID`, `APPLE_ID` and an app-specific `APPLE_PASSWORD` as secrets in `apps-release`, and set the repository variable `AGENTICOS_MACOS_SIGNING_ENABLED=true`. Commit only the certificate's public SHA-1 fingerprint in `scripts/macos_signing_identity.txt`, never the P12 or its password. The [desktop release configuration](../desktop.md#installers-and-updates) lists every secret.

With the variable off, releases fall back to the stable self-signed certificate made by `scripts/create_macos_signing_cert.sh`. Those releases are not notarized, and the pin must name that certificate instead.

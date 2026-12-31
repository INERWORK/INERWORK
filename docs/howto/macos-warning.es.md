---
source_sha: "348b5bb3269a"
---

# Por qué macOS muestra un aviso { #why-macos-shows-a-warning }

Una app de Mac se abre sin el diálogo **Apple no ha podido verificar esta app** solo si está firmada con un certificado Developer ID y notarizada por Apple. Las notas de cada [versión](https://github.com/Forks-inc/agenticos/releases/latest) indican si lo está. Abrir la app no le concede acceso a la pantalla ni al micrófono.

## Si el aviso sigue apareciendo { #if-the-warning-still-appears }

Una versión sin notarizar muestra el aviso al abrirla por primera vez. Mueve la app a Aplicaciones, intenta abrirla una vez y luego usa **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**, si tu organización lo permite. Sigue las [instrucciones de Apple](https://support.apple.com/es-es/102445). No desactives Gatekeeper de forma global.

Una versión notarizada que sigue mostrando el aviso se modificó después de firmarla. Bórrala y descárgala de nuevo desde la página de versiones.

## Instalar desde la línea de comandos { #install-from-the-command-line }

El [instalador del proyecto](https://github.com/Forks-inc/agenticos/blob/main/scripts/install_macos.sh) instala la versión adecuada para tu Mac. El script comprueba el checksum de la versión y la huella del editor guardada en el repositorio. Se detiene si la respuesta del pin falta o está mal formada, si la firma no coincide o si falla el checksum. Antes de publicar el checksum de Homebrew, el workflow de publicación monta ambas imágenes de Mac y verifica cada app con la huella del editor guardada. Un pin ausente, una firma no válida o un firmante distinto detienen la publicación.

## Conservar los permisos entre actualizaciones { #keep-permissions-across-updates }

Los permisos de Grabación de pantalla y Micrófono están ligados a la identidad de firma de la app. La primera actualización de una versión autofirmada a una notarizada cambia esa identidad, así que macOS vuelve a pedir estos permisos una vez. Las versiones posteriores mantienen el mismo certificado y, con él, los permisos. Activa solo los permisos que necesites en la configuración de la app o en los ajustes de macOS.

## Configurar la firma de versiones { #configure-release-signing }

Los mantenedores guardan el certificado Developer ID como P12 en base64 en `APPLE_CERTIFICATE`, y `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_TEAM_ID`, `APPLE_ID` y una contraseña específica de app `APPLE_PASSWORD` como secretos en `apps-release`, y activan la variable del repositorio `AGENTICOS_MACOS_SIGNING_ENABLED=true`. En el repositorio solo va la huella SHA-1 pública del certificado, en `scripts/macos_signing_identity.txt`, nunca el P12 ni su contraseña. La [configuración de publicación del escritorio](../desktop.md#installers-and-updates) enumera todos los secretos.

Con la variable desactivada, las versiones vuelven al certificado autofirmado estable creado por `scripts/create_macos_signing_cert.sh`. Esas versiones no están notarizadas y el pin debe nombrar ese certificado.

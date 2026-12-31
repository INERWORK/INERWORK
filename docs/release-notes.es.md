---
source_sha: "0d58006ab1a5"
---

# Notas de versión { #release-notes }

Cada cambio destacable de Inerwork, el más reciente primero. Esta página *es*
[`CHANGELOG.md`](https://github.com/Forks-inc/agenticos/blob/main/CHANGELOG.md)
del repositorio — se lee en el momento del build en lugar de copiarse, así que
el archivo y la página no pueden separarse. Las entradas en sí se quedan en
inglés, porque son el historial de commits.

El formato sigue [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) y las
versiones siguen [Semantic Versioning](https://semver.org/spec/v2.0.0.html) con
una excepción: Inerwork se queda en la versión mayor 1, así que un cambio al que
un despliegue tiene que reaccionar sale en una versión MINOR. Lee las notas de
una versión MINOR antes de actualizar.

Las versiones hasta la 1.137.0 se publicaron como AgenticOS, y sus entradas
conservan ese nombre y sus enlaces.

Hay dos cosas que se versionan aparte de la lista de abajo.

!!! info "`SPEC_VERSION`"

    El formato del spec del agent. Un agent publicado y el YAML exportado de un
    cliente lo llevan los dos, así que solo avanza hacia adelante y solo con una
    migración que mantenga cargables los documentos antiguos. Consulta
    [la referencia del spec](reference/spec.md).

!!! info "La cadena de migraciones"

    `backend/alembic/versions/`, comprimida en un único `0001_baseline`. Los ids
    de revisión que se nombran más abajo describen *cuándo* cambió algo, no un
    archivo que siga existiendo — los cambios de esquema se listan por lo que
    hacen.

<div class="agenticos-release-notes" markdown>

<!-- changelog -->

</div>

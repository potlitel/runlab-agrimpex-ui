# Design

## Context

Ver `proposal.md` para la motivación. Hechos observados en el código actual:

- `run-controls.tsx` resuelve `projectValue = project ?? (tree.projects.length === 1 ? tree.projects[0] : '')`; con varios projects envía `''` y `api.ts` omite el campo.
- `playwrightRunner.js` construye el target de cada `testId` sólo con la parte `archivo::título`; sin `grep`, se ejecuta el archivo completo. Sin `--project`, Playwright ejecuta los 4 projects del kit.
- Los eventos `test:completed` usan el id original sin proyecto; el frente guarda resultados en un mapa por id (`use-execution.ts`), por lo que varios projects colisionan.
- `publishEvidence()` nombra los adjuntos con `<reportId>__<testId>__<NN>`; `routes/errors.js` no lee `reports/agent/<runId>` y el agente descarta `descriptions` al recolectar.

Los artefactos OpenSpec viven en este repo, pero la implementación toca también `runlab-agrimpex-api` (repo hermano). No hay dependencias nuevas.

## Goals / Non-Goals

**Goals:**

- Ninguna corrida sin un proyecto bien resuelto y validado.
- Un test seleccionado ejecuta sólo ese test, en ese proyecto.
- Resultados y evidencias desambiguados por proyecto, también con agente remoto y programaciones.
- Alcance visible en la UI y estado de carga informativo.

**Non-Goals:**

- Cambiar la sintaxis de los ids del catálogo (`file::título`), compartida por reportes y analytics.
- Soportar ejecución multi-proyecto en una sola corrida; se hace una corrida por proyecto.
- Modificar la política de captura (`screenshot/trace/video`) del kit; sólo su publicación y visibilidad.

## Decisions

### Proyecto resuelto en la UI y validado en la API

La UI elige el proyecto (default cuando hay uno solo, elección obligatoria cuando hay varios) y la API valida ese valor contra `profile.collection.projects` antes de lanzar Playwright. Si falta o no existe, responde error con los proyectos disponibles.

- **Alternativa descartada**: default implícito en la API. Sin catálogo o con varios projects, reproduciría el comportamiento actual de «ejecutar todos».
- **Coste**: dos capas de validación y un mensaje de error nuevo.

### Filtro de títulos derivado en la API

Cuando llegan `testIds` y no hay `grep` explícito, `buildArgs()` deriva un regex alternado con los títulos (parte posterior a `::`) escapados, y lo pasa como `-g`. Un `grep` escrito por el usuario tiene prioridad.

- **Alternativa descartada**: construir el regex en la UI. Duplicaría la lógica en schedules y agente, y el front no conoce el formato exacto del reporter.
- **Coste**: escapado de caracteres especiales y verificación contra el catálogo real de 743 tests.

### Proyecto como campo, clave compuesta en la UI

Los eventos `test:*` pasan a incluir `project` junto al `id` original. La UI compone la clave `${id} [${project}]` para guardar y mostrar resultados; el reporte final ya usa ese formato cuando el JSON trae `projectName`.

- **Alternativa descartada**: cambiar el `id` emitido. Rompería la correspondencia con la selección y con los ids del catálogo.
- **Coste**: pequeño cambio en `use-execution.ts` y en la tabla de resultados para separar id base y sufijo al comparar con la selección.

### Evidencias con proyecto y galería unificada

El nombre publicado pasa a `<reportId>__<testId>__<project>__<NN>` y el manifiesto guarda `project`. `routes/errors.js` incluye `reports/agent/<runId>` y `agent/index.js` conserva `descriptions` en la respuesta de `/collect`. Cuando se superen los límites de tamaño, se emitirá un evento de aviso para que la UI lo muestre.

- **Alternativa descartada**: sufijo sólo en el manifiesto. Los archivos en disco seguirían colisionando entre projects.

### Programaciones con el mismo alcance

La programación reutiliza el mecanismo existente `paramsByTest.__project` y propaga `project`, `grep` y `workers` a `testControl.run` con el mismo significado que la ruta manual. Si la UI de programaciones no expone esos campos, se añaden al formulario con el proyecto por defecto del catálogo.

### Estado de carga

El componente de carga del catálogo ya existente se reutiliza; el cambio añade el texto del proyecto resuelto y la explicación de que la corrida está limitada a él. No se bloquea ninguna otra sección.

## Risks / Trade-offs

- **[El regex derivado no coincide con el título del reporter]** → escapar caracteres y validar contra un test real del catálogo antes de cerrar; mantener `grep` manual como escape.
- **[Consumidores que esperan ids sin proyecto]** → el id crudo no cambia; la UI compone la clave, y el cambio se documenta como aditivo en el contrato.
- **[Evidencias de projects distintos con el mismo test]** → el sufijo de proyecto evita sobrescritura; se comprueba en la galería con dos projects.
- **[Límite de 50 MB descarta adjuntos sin aviso]** → nuevo evento de aviso y mensaje visible en la UI.
- **[Despliegue descoordinado de dos repos]** → la API se despliega primero: acepta `project` y añade el campo sin exigirlo; la UI empieza a enviarlo después. Rollback: retirar el envío del proyecto y volver al comportamiento anterior.

## Migration Plan

1. API: validación/default de proyecto, filtro derivado, campo `project` en eventos, nombres de evidencia, galería de agente, descripciones y programaciones; verificar con tests del repo API.
2. UI: proyecto obligatorio/default, envío del proyecto, clave compuesta de resultados, avisos de evidencias y texto de carga; verificar con `npm run build`, `npm run lint` y `npm run test`.
3. Desplegar API y luego UI; probar en `:3002` una corrida de un solo test con 4 projects y una corrida programada.
4. Rollback: restaurar la API y retirar el envío de `project`/clave compuesta en la UI; los campos nuevos son ignorados por la versión anterior.

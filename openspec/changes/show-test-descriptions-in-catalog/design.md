# Design

## Context

Ver `proposal.md`: el catálogo de `/tests` solo conoce archivos, títulos y contadores. La UI consume `GET /api/tests/cached`, generado por `runlab-agrimpex-api/services/playwrightCollector.js` a partir de `playwright test --list --reporter=json`; el JSON de Playwright expone las anotaciones en `spec.tests[].annotations`, pero el colector actual solo conserva `file`, los `title` de suites/specs y compone el ID `archivo::describe › título`. El contrato `TestTree` de la UI declara `files: Record<string, string[]>` y el puerto 3002 sirve `dist/` estático, así que cualquier cambio visual requiere recompilar.

El change se documenta en `runlab-agrimpex-ui` por decisión del usuario, pero el trabajo abarca tres repositorios: el kit de Playwright, la API y la UI. La sesión de aplicación de OpenSpec queda limitada al root de la UI; los cambios en los otros dos repos se ejecutan de forma coordinada y se registran aquí.

## Goals / Non-Goals

**Goals:**

- Que los 743 tests de `playwright-kit-profesional` tengan una descripción explícita, verificable y legible.
- Que la descripción viaje desde el spec hasta el explorador y se muestre completa, con filtro o sin él.
- Que la búsqueda del explorador también motive por descripción.
- Que un gate automático detecte cualquier test sin descripción antes de cerrar el barrido.

**Non-Goals:**

- Renombrar tests o alterar los IDs `archivo::describe › título`.
- Incluir los tests de Vitest del dashboard, que no forman parte del catálogo de Playwright.
- Cambiar el reporte en español generado por el reporter de la suite de salud.
- Rediseñar el explorador más allá de añadir el texto de descripción y su búsqueda.

## Decisions

### 1. La descripción vive en la llamada a `test()`

Se usa `test('título', { annotation: { type: 'description', description: '…' } }, async …)`. Es la única fuente de verdad que sobrevive a movimientos del proyecto y que el `--list --reporter=json` ya expone, sin ejecutar el body del test.

Alternativas descartadas:

- **Comentario/JSDoc en el spec**: se lee con «Ver archivo», pero el colector lo ignora y nunca llega al listado.
- **Catálogo central separado**: evita editar 98 specs, pero puede desincronizarse del test al renombrarlo o borrarlo.
- **Descripción dentro del título**: se ve gratis, pero cambia los IDs, rompe selecciones guardadas y altera filtros y reportes.

### 2. Formato fijo `Describe · Prepara · Verifica`

Cada descripción SHALL tener tres segmentos breves en español: qué comportamiento describe, cómo se prepara el escenario y qué resultado se espera. El formato constante facilita la revisión por tandas y hace posible validar la cobertura de forma mecánica. Se asume el default propuesto y aceptado para arrancar; si el equipo prefiere texto libre, el cambio afecta solo al contenido, no al contrato ni a las tareas técnicas.

### 3. Contrato aditivo y tolerante a faltas

La API añade `descriptions: Record<testId, string>` al payload sin tocar `files`, `total` ni `projects`. La UI trata el mapa como opcional: si falta una entrada, muestra «Sin descripción» pero mantiene el test seleccionable. Así el cambio es compatible con respuestas antiguas y con perfiles cuyo catálogo se recolectó antes del despliegue.

### 4. Texto completo siempre visible

La descripción se renderiza bajo el título de cada test con ajuste de línea, sin `truncate` ni tooltips. Se descartan las alternativas de `details` plegable y tooltip porque el requisito explícito es que aparezca íntegramente en el listado, con filtro o sin él. El filtro existente se amplía para comparar también contra la descripción.

### 5. Barrido asistido con gate de cobertura

La inserción en los 98 specs se hace por tandas asistidas y se verifica con un script que ejecuta `--list` y falla si algún test carece de anotación o si la descripción está vacía. Se empieza con un piloto de dos tests (`health-preliberation-word-preview.spec.ts`) para validar el recorrido completo antes de escalar.

## Risks / Trade-offs

- **Volumen de contenido (743 descripciones)** → Piloto de 2 tests, revisión por carpetas y verificador de cobertura como gate; se prioriza consistencia del formato sobre extensión.
- **Aumento del payload del catálogo** → Mapa plano indexado por ID; medir el tamaño de `/tests/cached` tras el piloto y antes del barrido completo.
- **Desincronización descripción ↔ test** → Anotación inline en la propia llamada a `test()`; el verificador falla si un test nuevo no la incluye.
- **Cambio en tres repos con apply scope de UI** → Tareas etiquetadas por repositorio y checklist final explícito; la API y el kit se tratan como dependencias externas coordinadas.
- **UI servida desde `dist/` estático** → Reconstruir la compilación y recargar; sin esto, el cambio visual no se ve en `:3002` aunque la API ya devuelva descripciones.
- **Caché por perfil desactualizado** → Pulsar «Actualizar» tras cada tanda y verificar `timestamp` y número de descripciones en la respuesta.

## Migration Plan

1. Piloto: anotar los 2 tests de `health-preliberation-word-preview.spec.ts`, confirmar que `spec.tests[].annotations` contiene el texto y propagarlo por API y UI.
2. Recolectar y comprobar en `:3001/api/tests/cached` que el piloto expone `descriptions` y que la UI muestra el texto completo con y sin filtro.
3. Barrido por carpetas de `tests/`, con ejecución del verificador al final de cada tanda.
4. Cierre: catálogo completo con `descriptions` para los 743 IDs, `npm run build` en la UI, refresco del caché y comprobación visual final en `:3002/tests`.
5. Rollback: revertir anotaciones, propagación y render; no hay migración de datos ni cambios de IDs, y una nueva recolección restaura el catálogo anterior.

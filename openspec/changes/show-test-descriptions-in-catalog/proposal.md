# Proposal

## Why

El explorador de `/tests` muestra archivos, títulos y contadores, pero no explica qué describe ni qué valida cada test. Con 743 tests en 98 specs, entender un caso obliga a abrir el archivo; además, una descripción que viva solo en comentarios no puede ser mostrada por la UI porque el colector de la API descarta todo salvo la ruta y los títulos.

Después del refactor de la suite de Preliberación de Salud los títulos y el catálogo están sincronizados, pero esa sincronización no basta: el texto que explica el propósito de cada test no existe de forma verificable ni viaja hasta el listado renderizado.

## What Changes

- Declarar una descripción explícita en **todos** los tests de `playwright-kit-profesional` (743 tests en 98 specs, no solo los que devuelve un filtro), mediante `annotation: { type: "description", description: "…" }` en la propia llamada a `test()`, con el formato `Describe · Prepara · Verifica`.
- Extender el colector de la API (`services/playwrightCollector.js`) para leer `spec.tests[].annotations` del JSON de `playwright test --list --reporter=json` y publicar `descriptions: Record<testId, string>` en `/tests/cached` y `/tests/collect`, conservando `files`, `total` y `projects`.
- Ampliar el contrato `TestTree` de la UI y mostrar la descripción **completa** bajo cada test en el explorador, con filtro activo o sin él. La búsqueda también SHALL coincidir con el texto de la descripción.
- Añadir un verificador de cobertura que falle si cualquier test del proyecto carece de descripción o la tiene vacía, y usarlo como gate antes de dar por terminado el barrido.
- Refrescar el caché del catálogo («Actualizar») y reconstruir `dist/`, porque el puerto 3002 sirve la compilación estática.
- **BREAKING**: ninguno. Los IDs `archivo::describe › título`, los títulos, los reportes y las selecciones existentes no cambian.

## Capabilities

### New Capabilities

_(ninguna: el comportamiento pertenece al explorador ya existente)_

### Modified Capabilities

- `tests-page`: el catálogo de tests SHALL incluir y mostrar la descripción completa de cada test, sin depender de que haya un filtro activo.

## Impact

- **`playwright-kit-profesional`**: 98 specs / 743 tests reciben la anotación; se añade el script verificador de cobertura. Es el repo con mayor volumen de cambio.
- **`runlab-agrimpex-api`**: `services/playwrightCollector.js` y sus pruebas; el payload del catálogo crece con un mapa `descriptions` por ID de test.
- **`runlab-agrimpex-ui`**: `src/types/contract.ts`, `src/features/execution/components/test-explorer.tsx`, sus pruebas y la compilación estática servida en `:3002`.
- **Operación**: tras cada cambio de specs hay que volver a recolectar el catálogo; el caché por perfil no se actualiza solo.
- **Fuera de alcance**: los tests de Vitest del propio dashboard, renombrar tests, y modificar el reporte en español de Playwright.

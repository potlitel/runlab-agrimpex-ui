# Tasks

## 1. Piloto en el kit de Playwright (`playwright-kit-profesional`)

- [x] 1.1 Documentar la convención `Describe · Prepara · Verifica` y un ejemplo de anotación en `docs/` del kit; verificar que el ejemplo compila con `npx tsc --noEmit`.
- [x] 1.2 Anotar VP1 y VP2 en `tests/health-preliberation/health-preliberation-word-preview.spec.ts` con `annotation: { type: 'description', description: '…' }`; verificar que `npx playwright test --list --reporter=json tests/health-preliberation/health-preliberation-word-preview.spec.ts` expone el texto en `spec.tests[].annotations`.
- [x] 1.3 Crear el verificador de cobertura que recorre `--list` y falla si falta descripción; verificar que pasa con el piloto y falla con un spec temporal sin anotación.

## 2. Propagación en la API (`runlab-agrimpex-api`)

- [x] 2.1 Ampliar `extractTests()` en `services/playwrightCollector.js` para construir `descriptions[id]` desde `spec.tests[].annotations`, sin alterar `files`, `total` ni `projects`; verificar con pruebas unitarias que usen un JSON con y sin anotaciones.
- [x] 2.2 Incluir `descriptions` en el resultado cacheado de `/tests/collect` y `/tests/cached`; verificar con una prueba de ruta que ambos endpoints devuelven el mapa y que el caché se reemplaza al recolectar.

## 3. Contrato y render en la UI (`runlab-agrimpex-ui`)

- [x] 3.1 Ampliar `TestTree` en `src/types/contract.ts` con `descriptions?: Record<string, string>` y actualizar los mocks de catálogo; verificar que `pnpm test` (o el script equivalente) sigue en verde.
- [x] 3.2 Mostrar la descripción completa bajo cada test en `src/features/execution/components/test-explorer.tsx`, sin truncamiento y con marcador «Sin descripción» cuando falte; verificar con pruebas de componente que el texto íntegro aparece con y sin filtro.
- [x] 3.3 Incluir la descripción en la comparación del buscador del explorador; verificar con pruebas que un término presente solo en la descripción deja el test visible y actualiza el contador de visibles.

## 4. Barrido completo de descripciones (`playwright-kit-profesional`)

- [x] 4.1 Anotar todos los specs de `tests/health-preliberation/` y `tests/tmp-prelib-client-selection/`; verificar con el verificador que no queda ningún test sin descripción en ese subset.
- [x] 4.2 Anotar todos los specs de `tests/cenasa/`, `tests/desaduanes/` y `tests/logistic/`; verificar el subset con el verificador.
- [x] 4.3 Anotar todos los specs de `tests/extension-requests/`, `tests/imports-control/`, `tests/inbond/` y `tests/inhem/`; verificar el subset con el verificador.
- [x] 4.4 Anotar todos los specs de `tests/phytosanitary-preliberation/`, `tests/phytosanitary-import-permits/`, `tests/veterinary-preliberation/` y `tests/verification/`; verificar el subset con el verificador.
- [x] 4.5 Anotar los specs en la raíz de `tests/` y los restantes (`command-palette`, `config-*`, `delivery-orders`, `especialistas-proveedores`, `exportaciones`, `nomencladores`, `ordenes-entrega`, `reports`, `row-actions`, `user-profile`); verificar el subset con el verificador.
- [x] 4.6 Verificar cobertura total: el verificador declara 743 descripciones para 743 IDs y un diff de IDs antes/después confirma que ningún `archivo::describe › título` cambió.

## 5. Integración, refresco y validación final

- [x] 5.1 Recolectar el catálogo completo con «Actualizar» y verificar que `GET http://localhost:3001/api/tests/cached` contiene 743 entradas en `descriptions` y el mismo `total` que antes del cambio.
- [x] 5.2 Reconstruir `dist/` de la UI y verificar en `http://localhost:3002/tests` que las descripciones se muestran completas, tanto sin filtro como con `health-preliberation`, y que la búsqueda por texto de descripción funciona.
- [x] 5.3 Ejecutar `openspec validate "show-test-descriptions-in-catalog" --strict` y verificar que no hay errores; registrar la comprobación final de los tres repositorios.

## Workflow follow-up

- Archivar el change cuando la revisión de los tres repositorios esté completa.
- Verificar el resultado archivado y actualizar la spec principal de `tests-page` con las nuevas requirements.

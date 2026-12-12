# Proposal

## Why

La vista `/tests` concentra la tarjeta del proyecto, el catálogo, la configuración de corrida y la consola, pero varias acciones quedan ocultas tras texto plano o desplazamientos largos: no hay acceso directo al `README.md` del proyecto, ejecutar un único test obliga a pasar por la columna de configuración, los botones de corrida se pierden al hacer scroll y la consola ocupa espacio vertical aunque no se esté mirando. Este cambio mejora legibilidad, discoverability y velocidad de uso sin alterar contratos de ejecución ni de catálogo.

## What Changes

- **Visor de README en la tarjeta del proyecto**: nuevo botón «Ver README» (Lucide `BookOpen`) junto a «Ver archivo» y «Refrescar config». Al montar la tarjeta (y al cambiar de proyecto/perfil) se comprueba la existencia de `README.md` en la raíz del `projectPath` reutilizando la lectura de archivos existente (`testsApi.getFile`); si existe, el clic abre el `MarkdownViewer` existente con ese contenido y, si no existe o el proyecto no está configurado, el botón queda deshabilitado con Tooltip «No se encontró README.md».
- **Mejoras visuales en la tarjeta del proyecto**: las señales MCP en texto plano (`config.opencode.json`, `server:playwright`, …) pasan a Badges de Shadcn UI (`variant="outline"`/`secondary`, conservando la lista completa en el Tooltip); los metadatos Comando/Ruta/Catálogo llevan icono Lucide (`Terminal`, `Folder`, `FlaskConical`); la ruta larga se trunca con ellipsis y su Tooltip muestra la ruta completa.
- **Catálogo de tests (columna izquierda)**: las descripciones largas se truncan a una línea (`line-clamp-1`/`truncate`) con el texto completo en Tooltip al hover; los tests hijos bajo cada archivo llevan guía visual (`border-l border-border/50 pl-4 ml-4` o equivalente); al hacer hover sobre un test o un archivo aparecen acciones rápidas: `Play` (ejecutar solo ese test de inmediato, con la configuración vigente de «Configuración de corrida» — proyecto, workers, Docker, variables y apps, decisión confirmada por el usuario) y `Eye` (ver el archivo en el visor existente).
- **Configuración de corrida (columna derecha)**: el bloque de acciones («Ejecutar N test» / «Abortar») queda fijado con `sticky bottom-0 bg-background/95 backdrop-blur` para estar siempre visible; los controles se agrupan en secciones lógicas «Básico» (Proyecto/Workers), «Entorno» (Docker/Variables) y «Apps bajo prueba» (Accordion o Cards agrupadoras, sin cambiar los campos ni sus valores por defecto).
- **Layout general**: la consola de ejecución pasa a ser colapsable (minimizar/expandir) ganando espacio vertical; las cajas internas (lista de tests, inputs de configuración) usan fondo `bg-muted/30` para contrastar con `bg-card` de la tarjeta principal.
- Sin cambios de API ni de contratos: se reutilizan `testsApi.getFile`, `MarkdownViewer`, `TestFileDialog`, `useExecution.run` y los componentes UI existentes (Badge, Tooltip, Button, Collapsible/Accordion si aplica). No hay cambios **BREAKING**.

## Capabilities

### New Capabilities

- Ninguna.

### Modified Capabilities

- `tests-page`: nuevos requisitos observables sobre el botón «Ver README» y su estado deshabilitado, metadatos con Badges/iconos y ruta truncada con Tooltip, truncado de descripciones con Tooltip, guía visual de tests hijos, acciones rápidas por hover (Play inmediato con la config vigente y Eye), footer de corrida fijo, secciones agrupadas de configuración, consola colapsable y contraste de fondo de cajas internas. Los requisitos vigentes de coreografía visual (escalonado, transiciones, movimiento reducido) no cambian y deben seguir cumpliéndose.

## Impact

- Código afectado (solo `runlab-agrimpex-ui`): `src/features/execution/tests-page.tsx`, `components/project-context-card.tsx`, `components/test-explorer.tsx`, `components/run-controls.tsx`, `components/execution-console.tsx`, posiblemente `components/test-file-dialog.tsx` (solo si el visor de README comparte diálogo) y tests co-localizados (`project-context-card.test.tsx`, `test-explorer.test.tsx`, `run-controls.test.tsx`, `execution-console.test.tsx`, `tests-page.test.tsx`).
- Reutilización: `MarkdownViewer` (`src/features/docs/`), `testsApi.getFile('README.md')` (`src/lib/api.ts`, ruta relativa al `projectPath`), `useExecution.run`/`RunOptions`, Badge/Tooltip/Button de `src/components/ui/`.
- Decisión de diseño pendiente de reflejar en `design.md`: hoy Proyecto/Workers/Docker/Variables/Apps son estado local de `RunControls`; para que el `Play` del catálogo ejecute «con la configuración actual» hay que elevar o compartir ese estado (p. ej. vía `TestsPage`/`useExecution`) sin cambiar el payload de corrida.
- Sin dependencia de cambios en `runlab-agrimpex-api` en el alcance acordado: la existencia del README se detecta con la lectura de archivos existente al montar la tarjeta, no con un endpoint nuevo.
- Riesgos a verificar en implementación: que `GET /tests/file` admita `README.md` en la raíz (y devuelva error distinguible si no existe), que el Tooltip funcione sobre un botón deshabilitado, y que `sticky`/`Collapsible` no rompan el scroll interno del catálogo ni el `prefers-reduced-motion`.

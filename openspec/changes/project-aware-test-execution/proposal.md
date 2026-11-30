# Proposal

## Why

Al ejecutar un test seleccionado en `/tests`, el dashboard no envía el proyecto de Playwright: con 4 projects configurados la API omite `--project` y Playwright ejecuta el test en todos ellos. Además, el `testId` sólo aporta el archivo, por lo que sin `grep` se ejecutan todos los tests del spec. El resultado es una corrida fallida, evidencias sobrescritas o descartadas por límite de tamaño, y una UI que muestra sólo el último resultado porque los eventos en vivo colisionan por id.

## What Changes

- La UI SHALL seleccionar siempre un único proyecto de Playwright antes de ejecutar: usa el primero del catálogo por defecto cuando sólo hay uno y obliga a elegir cuando hay varios; el proyecto elegido SHALL enviarse en la petición.
- Cuando el usuario selecciona tests concretos, la UI SHALL enviar un `grep` derivado de sus títulos para no ejecutar el archivo completo; la ausencia de selección SHALL seguir ejecutando el catálogo completo del proyecto elegido.
- El alcance de la corrida (proyecto, cantidad de tests, fuente de entorno y Docker) SHALL mostrarse en los controles antes de ejecutar, y el estado de carga del catálogo SHALL ser informativo y no bloquear el resto de la vista.
- La API SHALL validar el proyecto contra el catálogo del perfil y SHALL NO ejecutar todos los projects de forma implícita; un proyecto ausente o inválido SHALL resolverse con un error accionable, nunca con una corrida ambigua.
- Los eventos en vivo y el reporte final SHALL identificar cada resultado con `testId [project]`; la UI SHALL conservar resultados por esa clave para que dos projects del mismo test no se sobrescriban.
- Las evidencias publicadas SHALL incluir el proyecto en su nombre y manifiesto; la galería SHALL mostrar también las evidencias de corridas del agente y conservar las descripciones recolectadas por él.
- Las programaciones SHALL reenviar proyecto, `grep` y `workers`, para que una corrida programada tenga el mismo alcance que una manual.

## Capabilities

### New Capabilities

- `project-aware-execution`: contrato compartido UI↔API para ejecutar tests en un único proyecto de Playwright, con identidad de resultados y evidencias por proyecto y alcance explícito en la interfaz.

### Modified Capabilities

Ninguna. La spec existente `tests-page` describe únicamente la coreografía visual y no cambia sus requisitos.

## Impact

- UI (`runlab-agrimpex-ui`): `src/features/execution/components/run-controls.tsx`, `src/features/execution/components/test-explorer.tsx`, `src/features/execution/use-execution.ts`, `src/lib/api.ts`, `src/types/contract.ts` y tests asociados.
- API (`runlab-agrimpex-api`, repo hermano): `routes/tests.js`, `services/playwrightRunner.js`, `services/testControl.js`, `services/agentRegistry.js`, `agent/index.js`, `services/scheduler.js`, `routes/errors.js` y `routes/reports.js`.
- Contrato REST/Socket.io: `TestRunRequest` reutiliza `project`/`grep` y los eventos `test:*` añaden el campo `project` junto al id original. La UI compone la clave con sufijo; ningún consumidor existente pierde el id base.
- Sin dependencias nuevas.

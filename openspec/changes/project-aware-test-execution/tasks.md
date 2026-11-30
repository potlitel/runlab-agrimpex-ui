# Tasks

## 1. API: proyecto válido y ejecución acotada

- [x] 1.1 Validar en `routes/tests.js` que `project` pertenece a la colección del perfil y rechazar peticiones sin proyecto o con un proyecto inexistente con un mensaje que liste los disponibles; verificado con tests de la ruta que comprueban que no se lanza `testControl.run` en esos casos.
- [x] 1.2 Modificar `buildArgs()` en `services/playwrightRunner.js` para derivar un `-g` escapado desde los títulos de `testIds` cuando no haya `grep` explícito, y añadir `--project` sólo con el proyecto validado; verificado con tests que inspeccionan los args generados para un test, varios tests y sin selección.
- [x] 1.3 Registrar el proyecto usado en el reporte y en el evento de inicio; verificado comprobando que el payload de `execution:started` y el JSON final contienen el proyecto.

## 2. API: resultados y evidencias por proyecto

- [x] 2.1 Añadir el campo `project` a los eventos `test:output`, `test:started` y `test:completed`, manteniendo el `id` original; verificado con tests de emisión que comprueban el payload y la sala `profile:<id>`.
- [x] 2.2 Incluir el proyecto en el nombre publicado y en el manifiesto de evidencias de `publishEvidence()`; verificado con un test que publica el mismo test para dos projects y comprueba que no se sobrescriben.
- [x] 2.3 Emitir un aviso cuando se descarten adjuntos por el límite de tamaño; verificado con un test que simula superar el límite y comprueba el evento y su mensaje.

## 3. API: agente, galería y programaciones

- [x] 3.1 Conservar `descriptions` en la respuesta de `/collect` del agente y hacer que `routes/tests.js` no las sobrescriba con un objeto vacío; verificado con un test de ida y vuelta por agente.
- [x] 3.2 Hacer que `routes/errors.js` lea también `reports/agent/<runId>` y muestre las evidencias del agente en la galería; verificado con un test que crea una corrida de agente con una imagen y la encuentra por `/api/errors`.
- [x] 3.3 Propagar `project`, `grep` y `workers` desde la programación a `testControl.run` (reutilizando `paramsByTest.__project` si ya existe); verificado con un test de scheduler que inspecciona las `options` enviadas.

## 4. UI: selección y envío del proyecto

- [x] 4.1 Resolver el proyecto en `run-controls.tsx`: primero del catálogo si hay uno solo, elección obligatoria si hay varios, y mostrarlo como texto en los controles; verificado con tests que comprueban el valor inicial, la deshabilitación de «Ejecutar» sin proyecto y el proyecto enviado en `onRun`.
- [x] 4.2 Enviar siempre `project` desde `use-execution.ts`/`api.ts` y mostrar el alcance (proyecto, tests seleccionados, entorno y Docker) antes de ejecutar; verificado con un test que intercepta la petición y comprueba el body.

## 5. UI: resultados por proyecto y avisos

- [x] 5.1 Componer la clave `${id} [${project}]` al guardar resultados en vivo y conservar el `id` base para comparar con la selección; verificado con un test que emite dos resultados del mismo test en projects distintos y comprueba dos filas.
- [x] 5.2 Mostrar el aviso de evidencias descartadas y el texto de carga con el proyecto resuelto; verificado con tests que comprueban el mensaje al recibir el evento de aviso y el estado de carga del catálogo.

## 6. Verificación integral

- [ ] 6.1 Desplegar primero la API y luego la UI, y ejecutar en `:3002` un test seleccionado con 4 projects disponibles, comprobando que corre sólo en el proyecto elegido, que la tabla y la galería muestran un único resultado con sufijo y que una programación respeta el mismo alcance; verificado con `npm run build`, `npm run lint`, `npm run test` en la UI y con la suite de tests del repo API.

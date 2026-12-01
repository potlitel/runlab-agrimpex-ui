# Tasks

## 1. Contrato y utilidades de la UI

- [x] 1.1 Ampliar `SystemUpdateRepoStatus` en `src/types/contract.ts` con los campos conocidos (`label`, `dir`, `ok`, `branch`, `behind`, `ahead`, `dirty`, `head`, `error`, `updated`, `installed`) y agregar `SystemUpdateLogEntry` y `SystemUpdateLogResponse`; verificar con `npm run build` que no rompe los consumidores actuales.
- [x] 1.2 Agregar `systemApi.updateLog(limit?)` y `systemApi.clearUpdateLog(token)` en `src/lib/api.ts` usando los helpers existentes (`get`, `del`/`api.delete` y `withAdminToken`); verificar con `npx tsc -b` y una prueba de `api.test.ts` que las rutas y la cabecera `x-update-token` se construyen correctamente.
- [x] 1.3 Crear `src/features/settings/system-updates.ts` con `repoStatusView` (prioridad error → actualizado → pendiente por `behind` → cambios locales → al día) y `mergeSystemLogs` (dedupe por `id`, fallback `${at}|${type}|${message}`, orden por `at`, límite 200); verificar con pruebas unitarias que cubran payloads desconocidos, duplicados y recorte.

## 2. Bitácora persistida en la API (`../runlab-agrimpex-api`)

- [x] 2.1 Crear `services/systemUpdateLog.js` con `append`, `list(limit)` y `clear`: archivo `<RUNLABQA_DATA_DIR>/logs/system-update.jsonl`, `id` con `crypto.randomUUID()`, mensajes truncados a 4000 caracteres, máximo 500 entradas, compactación con temporal + `rename`, cola de escritura y lectura tolerante a líneas corruptas; verificar con una prueba de servicio sobre un directorio temporal.
- [x] 2.2 Agregar `services/systemUpdateLog.test.js` (o equivalente con `node:test`) que compruebe append/listado tras reinicio simulado, deduplicación por `id`, rotación al superar 500, mensajes largos truncados, línea corrupta ignorada y limpieza idempotente; verificar con `node --test services/systemUpdateLog.test.js`.
- [x] 2.3 Modificar `routes/system.js` para crear la entrada con `id` en `emit`, anexarla antes de emitir, y exponer `GET /api/system/update-log` (limit 1–500, sin token) y `DELETE /api/system/update-log` (mismo `requireUpdateToken`); verificar con pruebas de ruta: 200 con entradas, 503 sin `UPDATE_TOKEN`, 401 con token inválido y archivo intacto tras el rechazo.
- [x] 2.4 Actualizar `swagger.js` con ambos endpoints y documentar en `README.md` la ruta del archivo, el tope de 500 eventos, la rotación y que la limpieza exige `UPDATE_TOKEN`; verificar con `node --check swagger.js` y revisando `GET /api/docs/` en desarrollo.

## 3. Hook de estado del sistema

- [x] 3.1 Ajustar `use-system-settings.ts` para exponer `loading` (`isPending`), `refreshing` (`isFetching`), `enabled: boolean | null` y conservar el último `updates` ante error de refetch; verificar con una prueba del hook o del componente que el estado desconocido no se renderiza como deshabilitado.
- [x] 3.2 Consumir la respuesta de `update` y exponer `lastResult` (datos + instante) y `updateError`, manteniendo el toast solo para errores de transporte; verificar con una prueba que un `success`/`results` llegue al consumidor sin depender del socket y que un `401`/`503` no borre el token.
- [x] 3.3 Integrar la consulta de historial, el buffer de eventos vivos y la mutación de limpieza: `logsQuery` con `retry: false`, `mergeSystemLogs`, `historyAvailable`, `clearLogs(token)` que vacía caché y buffer solo tras confirmación; verificar con pruebas de hook/componente para historial disponible, 404 y limpieza rechazada.

## 4. Tarjeta de actualizaciones

- [x] 4.1 Actualizar el encabezado y el botón «Actualizar» para usar `refreshing` en spinner y `disabled`, y renderizar el estado de habilitación en tres valores («Consultando…», «habilitada», «deshabilitada»); verificar con pruebas de componente que el botón se deshabilita y gira durante `refreshing`.
- [x] 4.2 Reemplazar el volcado JSON por la vista de `repoStatusView`: etiqueta, rama, `head`, pendientes `behind`/`ahead`, archivos sucios, error o actualización, con el JSON completo dentro de un `<details>`; verificar con pruebas de componente para repo al día, pendiente, sucio, inválido y con campos extra.
- [x] 4.3 Mostrar el banner de resultado (`success`, `error`, `disabled`, `results`) con `role="status"`/`role="alert"`, conservar el token ante rechazo y limpiarlo tras éxito; verificar con pruebas de componente que el resultado se ve aunque no haya eventos de socket.
- [x] 4.4 Separar el error de `GET /system/updates` del formulario: mostrar el error y el último estado conocido sin deshabilitar token ni ejecución; verificar con pruebas de componente para fallo inicial y fallo tras datos previos, incluyendo que «Actualizar» reintenta.

## 5. Tarjeta de eventos del sistema

- [x] 5.1 Renderizar la bitácora fusionada (historial + vivo), con aviso «Historial no disponible» cuando la API no exponga el endpoint, y deshabilitar «Limpiar» sin token con una pista visible; verificar con pruebas de componente para carga inicial, evento en vivo, duplicado y endpoint ausente.
- [x] 5.2 Conectar «Limpiar» a `clearLogs(token)`: spinner mientras limpia, confirmación con el número de eventos borrados y conservación de la vista si la API responde `401`/`503`; verificar con pruebas de componente que no se simula una limpieza exitosa.
- [x] 5.3 Documentar en `README.md` de la UI el origen de la bitácora, la persistencia en la API y el requisito de token para limpiar; verificar que la sección de Ajustes > Sistema del README coincida con la UI.

## 6. Verificación de integración

- [x] 6.1 Ejecutar en la UI `npm run lint`, `npm test` y `npm run build`; verificar que todo pasa sin errores ni advertencias nuevas.
- [x] 6.2 Ejecutar en `../runlab-agrimpex-api` `npm test`; verificar que las pruebas nuevas y las existentes pasan.
- [x] 6.3 Probar manualmente en `http://localhost:3002/settings` → Sistema: refresco con spinner, estado desconocido/habilitado/deshabilitado, repos legibles, actualización con token válido e inválido, recarga con historial persistido, evento duplicado y limpieza autorizada/no autorizada.
- [x] 6.4 Detener la API o simular 404 en `/system/update-log` y verificar que la UI mantiene los eventos en vivo, avisa del historial no disponible y no bloquea la ejecución de actualizaciones.

## Workflow follow-up

- Archivar `settings-admin` antes o junto con este change para consolidar la capability `settings-ui` sin requisitos solapados.
- Archivar este change una vez verificadas las pruebas y la revisión del proyecto.

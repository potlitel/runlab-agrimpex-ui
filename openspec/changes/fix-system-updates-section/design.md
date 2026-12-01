# Design

## Context

Ver `proposal.md` — Why. El estado actual relevante:

- `useSystemSettings` consulta `GET /system/updates` con `retry: false`, guarda los eventos `system:update` en un `useState` y expone `loading = isPending`. La mutación descarta la respuesta (`updateMutation.mutateAsync(token)` no se consume).
- `SystemSection` vuelca `JSON.stringify(repo)` en un `<pre>`, trata `enabled === true` como único caso positivo y bloquea toda la tarjeta de actualizaciones cuando `updatesQuery.error` existe.
- La API (`../runlab-agrimpex-api`) expone `GET /system/updates` sin token y `POST /system/update` protegido por `UPDATE_TOKEN` con comparación de tiempo constante. `services/selfUpdate.js` devuelve por repo `key`, `label`, `dir`, `ok`, `branch`, `behind`, `ahead`, `dirty`, `head`, `error`, `updated` e `installed`.
- El evento `system:update` se emite globalmente (`io.emit`) con `{ message, type, at }`; no hay bitácora persistida.
- `RUNLABQA_DATA_DIR` es la raíz de persistencia (`/data` en Docker con volumen nombrado; raíz de la API en desarrollo). Ya existen `profiles/` y `config-backups/` allí.

## Goals / Non-Goals

**Goals:**

- Que el estado, el resultado y la bitácora sean confiables aunque el socket falle o el usuario recargue.
- Que la vista por repositorio sea operativa y legible sin perder la capacidad de diagnosticar campos nuevos.
- Persistir eventos en el filesystem de la API con crecimiento acotado y limpieza autorizada.
- Mantener compatibilidad: UI y API pueden desplegarse en cualquier orden, con degradación explícita.

**Non-Goals:**

- Añadir autenticación general, base de datos o streaming de logs de `npm install`.
- Cambiar el flujo de `git pull`/`npm install` de `selfUpdate.js`.
- Persistir el token de actualización en el navegador.
- Historial por perfil: la actualización es global al stack, no pertenece a un perfil.

## Decisions

### 1. Estado de consulta derivado de React Query, sin duplicarlo

El hook expone `loading` (solo `isPending`), `refreshing` (`isFetching`) y `enabled: boolean | null` derivado de `updates === undefined ? null : updates.enabled === true`. La tarjeta usa `loading` para el texto inicial y `refreshing` para el spinner y `disabled` del botón. React Query conserva `data` ante un error de refetch, así que “último estado conocido + error” sale gratis.

Alternativa descartada: mantener un `useState` de habilitación; se desincroniza del caché y complica el reintento.

### 2. La respuesta HTTP es la fuente principal del resultado; el socket es complementario

`update` devuelve la promesa de `systemApi.update(token)`. El hook guarda `lastResult: { data: SystemUpdate; at: number } | null` en éxito y `updateError` en fallo. La tarjeta muestra un banner con `role="status"`/`role="alert"` a partir de `success`, `error`, `disabled` y `results`; el toast queda solo para errores de transporte. Los eventos del socket siguen apareciendo en la bitácora, pero el resultado no depende de ellos.

Alternativa descartada: esperar el evento `system:update` final; si el socket se reconecta tarde o el navegador lo pierde, el usuario no tiene cierre de la operación.

### 3. Adaptador puro para describir cada repositorio

Se agrega un módulo `src/features/settings/system-updates.ts` con funciones puras:

- `repoStatusView(repo)`: prioriza `ok === false` → error; `updated === true` → actualizado; `behind > 0` → pendiente (`N` commits); `dirty > 0` → advertencia; resto → al día. Devuelve etiqueta, badges y pares clave/valor.
- `mergeSystemLogs(persisted, live)`: normaliza, deduplica y ordena.

Así el componente queda declarativo y los casos se prueban sin renderizar. El contrato `SystemUpdateRepoStatus` documenta los campos conocidos (`label`, `dir`, `ok`, `branch`, `behind`, `ahead`, `dirty`, `head`, `error`, `updated`, `installed`) y conserva `[key: string]: unknown`; el JSON crudo va en un `<details>` etiquetado «Ver datos crudos».

Alternativa descartada: mantener el `<pre>` como vista principal; no responde a la pregunta operativa “¿qué falta actualizar?”.

### 4. Bitácora persistida en la API, no en el navegador

La API es la fuente de verdad porque el usuario pidió persistencia en su filesystem, y porque así el historial es el mismo para cualquier pestaña o equipo. El backend:

- Anexa cada evento a `<RUNLABQA_DATA_DIR>/logs/system-update.jsonl` con `{ id, at, message, type }`. `id` se genera con `crypto.randomUUID()` y viaja también en el evento de socket, de modo que la UI deduplica historial y vivo por `id`; si faltara, usa la clave `${at}|${type}|${message}`.
- Mantiene como máximo 500 entradas y trunca mensajes a 4000 caracteres. Al superar el límite, compacta con archivo temporal + `rename` (misma estrategia atómica que `stackConfig`).
- Serializa escrituras con una cadena de promesas para evitar intercalados entre eventos concurrentes.
- Ignora líneas JSON corruptas al leer y nunca propaga errores de bitácora al flujo de actualización (se registran en consola).

`GET /api/system/update-log?limit=200` (sin token, igual que `/updates`) devuelve `{ entries, total, available: true }`, con `limit` acotado a 1–500. `DELETE /api/system/update-log` exige `x-update-token` mediante el mismo `requireUpdateToken` (503 sin `UPDATE_TOKEN`, 401 inválido) y responde `{ success: true, cleared }`; es atómico y tolera archivo inexistente. Alternativa descartada: `localStorage`/`sessionStorage`; no cumple “mismo filesystem de la API”, no se comparte y acumula datos en el cliente.

### 5. Fusión de historial y eventos en la UI

El hook mantiene:

- `logsQuery` (`['system','update-log']`, `retry: false`) para el historial.
- Un buffer de eventos vivos del socket (máximo 200) en `useState`.
- `logs = mergeSystemLogs(logsQuery.data?.entries ?? [], live)` ordenado por `at` y recortado a 200.

El botón «Limpiar» usa el mismo token local del formulario, llama a `DELETE` y, al confirmar, vacía el buffer y actualiza el caché de la query. Sin token, el botón se deshabilita con una pista visible. Si el endpoint no existe (404) o falla, se muestra «Historial no disponible» pero los eventos en vivo siguen visibles y la limpieza persistida queda deshabilitada; no se finge una limpieza local.

### 6. El error de estado no bloquea la operación

`settings.error` se pinta dentro de la tarjeta junto al estado conocido (o como estado desconocido si no hay datos) y solo condiciona el badge/lista. El formulario de token y el botón de ejecución dependen únicamente de `token.trim()` y `updating`. Esto permite reintentar la actualización aunque `GET /system/updates` esté caído, que es justo cuando más falta hace.

### 7. Pruebas por capas

- Unitarias (Vitest) de `repoStatusView` y `mergeSystemLogs`: deduplicación por `id` y por clave, orden, límite 200, payloads desconocidos.
- Componente (`@testing-library/react`, patrón de `config-section.test.tsx`) con un `settings` falso: spinner/disabled con `refreshing`, tres estados de habilitación, repos legibles, banner de resultado, error sin bloqueo y botón Limpiar.
- API (`node:test`): append/listado/rotación/limpieza con `RUNLABQA_DATA_DIR` temporal; 503 sin `UPDATE_TOKEN`, 401 con token inválido y archivo intacto. Swagger actualizado.

## Risks / Trade-offs

- **Escritura concurrente o proceso terminado a mitad de línea** → append por línea + lectura tolerante + compactación atómica; a lo sumo se pierde el último evento.
- **Crecimiento del archivo** → tope de 500 entradas y 4 KB por mensaje; compactación al superar el límite.
- **Exposición de rutas en el historial** → `GET /updates` ya devuelve `dir`; se evita registrar tokens, variables de entorno o salida cruda de comandos, y se trunca el mensaje.
- **UI desplegada antes que la API** → la consulta de historial falla y se degrada a eventos en vivo; no rompe la sección.
- **Dos pestañas limpiando a la vez** → la segunda limpieza es idempotente (`cleared` puede ser 0).
- **Evento durante una limpieza** → las escrituras y la limpieza comparten la cola; el evento posterior a la limpieza se conserva, lo cual es el comportamiento esperado.
- **Payload del socket con `id` nuevo** → aditivo; consumidores actuales que solo leen `message`/`type`/`at` siguen funcionando.

## Migration Plan

1. **API primero**: desplegar el servicio de bitácora y las rutas. No requiere variables nuevas; el archivo se crea bajo `RUNLABQA_DATA_DIR/logs/`, cubierto por el volumen `runlabqa-data` en Docker.
2. **UI después**: al detectar los endpoints, carga el historial; si la API aún es vieja, opera con eventos en vivo.
3. **Rollback**: revertir la UI no afecta la API. Revertir la API deja el archivo huérfano e inocuo; puede eliminarse manualmente (`logs/system-update.jsonl`). No hay migración de datos ni cambios de esquema.
4. **Compatibilidad**: no se modifican endpoints existentes ni el formato de `POST /system/update`; solo se agrega `id` al evento `system:update`.

## Open Questions

Ninguna pendiente que afecte specs, enfoque o tareas.

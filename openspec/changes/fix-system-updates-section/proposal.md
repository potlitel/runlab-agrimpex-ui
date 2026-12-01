# Proposal

## Why

La sección **Sistema → Actualizaciones del sistema** funciona hoy como una vista de depuración: muestra el JSON crudo de cada repositorio, ignora la respuesta de la actualización, no distingue entre “consultando” y “deshabilitada” y bloquea todo el formulario cuando falla el `GET` de estado. Además, la bitácora de eventos vive solo en memoria del navegador, por lo que se pierde al cambiar de pestaña o recargar y no queda evidencia cuando falla el socket.

Esto genera desconfianza operativa justo en la pantalla desde la que se actualiza el propio dashboard: el usuario no sabe si hay actualizaciones, si la operación terminó bien o qué ocurrió después.

## What Changes

- **Refresco visible y no bloqueante**: el botón “Actualizar” usa `isFetching`, gira durante cualquier consulta y se deshabilita mientras hay una en curso.
- **Tres estados de habilitación**: “consultando”, “habilitada” y “deshabilitada”; el estado desconocido ya no se presenta como un dato confirmado.
- **Resultado de la actualización**: se consume la respuesta de `POST /system/update` (`success`, `error`, `disabled`, `results`) y se muestra un resumen persistente en la tarjeta, sin depender solo del socket. Los eventos en vivo siguen alimentando la bitácora.
- **Vista legible por repositorio**: etiqueta, rama, commit (`head`), commits pendientes (`behind`/`ahead`), archivos sucios y estado (`ok`, `updated`, `installed`, `error`) con un resumen por repo. El JSON crudo queda en un detalle expandible para diagnóstico.
- **Bitácora persistida en el backend**: los eventos `system:update` se anexan a un archivo JSONL en el filesystem de la API (`RUNLABQA_DATA_DIR`), con rotación acotada. Se agregan `GET /system/update-log` (lectura) y `DELETE /system/update-log` (limpieza protegida con `UPDATE_TOKEN`).
- **Carga, fusión y deduplicación de eventos**: la UI carga el historial al montar, lo fusiona con los eventos del socket, elimina duplicados y conserva los últimos 200. “Limpiar” borra la bitácora del backend y no solo la vista local.
- **Degradación del error de estado**: si falla `GET /system/updates`, se muestra el error dentro de la tarjeta, se conserva el último estado conocido y el formulario de actualización sigue disponible para reintentar con token.
- **Contrato tipado**: se documentan los campos conocidos de `SystemUpdateRepoStatus` y se agregan tipos para la bitácora, manteniendo la compatibilidad con campos adicionales del backend.

Sin cambios incompatibles: los endpoints nuevos son aditivos y la UI tolera que la API todavía no los exponga.

## Capabilities

### New Capabilities

- `settings-ui`: comportamiento de la sección de sistema en Ajustes, incluyendo estado y ejecución de actualizaciones, vista por repositorio, feedback de resultados y bitácora persistida.

### Modified Capabilities

- Ninguna. `settings-ui` no existe todavía en `openspec/specs/`; el change en curso `settings-admin` la declara por primera vez. Este change agrega requisitos con nombres propios para evitar duplicar el requisito general de actualizaciones del sistema.

## Impact

- **UI (`runlab-agrimpex-ui`)**:
  - `src/features/settings/use-system-settings.ts`
  - `src/features/settings/components/system-section.tsx`
  - `src/lib/api.ts` (`systemApi.updateLog`, `systemApi.clearUpdateLog`)
  - `src/types/contract.ts` (`SystemUpdateRepoStatus`, `SystemUpdateLogEntry`, respuesta de bitácora)
  - Pruebas nuevas de componente y hook.
- **API (`../runlab-agrimpex-api`, repositorio hermano)**:
  - `services/systemUpdateLog.js` (nuevo): append, listado acotado, limpieza y rotación.
  - `routes/system.js`: registrar cada evento y exponer `GET`/`DELETE /api/system/update-log`.
  - `swagger.js` y pruebas de rutas/servicio.
- **Persistencia**: archivo `logs/system-update.jsonl` bajo `RUNLABQA_DATA_DIR` (por defecto, el directorio de la API), sin base de datos ni dependencias nuevas.
- **Compatibilidad**: si la API no tiene los endpoints de bitácora, la UI muestra los eventos en vivo y un aviso de historial no disponible; la limpieza queda deshabilitada.
- **Coordinación**: conviene archivar `settings-admin` antes o junto con este change para que la capability `settings-ui` quede consolidada sin requisitos solapados.

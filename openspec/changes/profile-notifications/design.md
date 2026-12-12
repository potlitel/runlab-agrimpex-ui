# Design

## Context

Ver `proposal.md`. El estado actual relevante, verificado en el código:

- La API resuelve el perfil por cabecera `X-Profile-Id` o perfil activo y adjunta rutas en `req.profile` (`middleware/resolveProfile.js`, `services/profileManager.js`).
- Los clientes Socket.io se unen a la sala `profile:<id>` con `profile:join`, y los servicios emiten a esa sala (`server.js`, `services/scheduler.js`).
- La documentación ya se descubre y valida con `services/markdownDocs.js` (`resolveDocsRoot`, `scanMarkdownRoot`), que devuelve por archivo `path`, `relativePath`, `mtimeMs` y `name`, y ya aplica exclusiones y límites.
- La configuración del perfil se valida y fusiona a mano en `routes/config.js`; no hay librería de schema.
- La UI usa TanStack Query con `staleTime: 10s`, `useSocket()` para eventos tipados y componentes shadcn ya presentes (`Popover`, `Switch`, `Badge`, `ScrollArea`).
- El cambio se planifica en el root OpenSpec de `runlab-agrimpex-ui`, pero las modificaciones de API viven en el repo hermano `runlab-agrimpex-api`.

## Goals / Non-Goals

**Goals:**

- Persistir notificaciones por perfil en filesystem con escrituras seguras y contrato REST estable.
- Entregar avisos en tiempo real sin acoplar la UI a detalles del watcher.
- Detectar documentación nueva reutilizando el descubrimiento de docs existente, sin dependencias nuevas.
- Mantener la configuración de notificaciones dentro del guardado de configuración del proyecto.
- Aislar datos y eventos por perfil.

**Non-Goals:**

- Detección automática de fallos de tests (`testFailures` queda como flag persistido, listo para una capacidad futura).
- Borrado individual, agrupación, silenciado por tipo, sonido o notificaciones del navegador.
- Navegación profunda desde una notificación a un documento concreto.
- Migración de notificaciones históricas de otros perfiles o de datos existentes.
- Cambiar la autenticación: el aislamiento sigue dependiendo del perfil resuelto, como el resto de la API.

## Decisions

### 1. Archivo por perfil con escritura atómica

Nueva ruta en `profilePaths()`: `profiles/<id>/notifications.json`. Contenido:

```json
{
  "version": 1,
  "items": [
    {
      "id": "uuid",
      "type": "docs_new",
      "severity": "info",
      "title": "Nuevo documento: guia.md",
      "body": "docs/guia.md",
      "read": false,
      "createdAt": "2026-12-11T10:00:00.000Z",
      "data": { "path": "docs/guia.md" }
    }
  ]
}
```

- `services/notificationManager.js` centraliza `read`, `list`, `create`, `markRead`, `markAllRead` y `normalizeConfig`.
- Escritura con archivo temporal en el mismo directorio + `rename` para evitar JSON truncado; el proceso Node es único, pero dos requests concurrentes pueden intercalarse, así que los métodos de escritura son síncronos (`writeFileSync`) y cortos.
- Límite de 200 entradas (las más recientes), aplicado al crear.
- Lectura tolerante: JSON inválido o archivo ausente devuelve lista vacía; la siguiente escritura regenera el archivo.
- Orden canónico descendente por `createdAt`; desempate por `id` para estabilidad.

Alternativa descartada: un JSON global con todas las notificaciones. Rompe el aislamiento por perfil, complica el borrado de perfiles y mezcla datos que hoy están separados.

### 2. API REST y forma de las respuestas

`routes/notifications.js`, montado como `/api/notifications` después de `resolveProfile`:

- `GET /` → `{ notifications: Notification[], unreadCount: number, total: number }`.
- `PATCH /:id/read` → `{ notification: Notification }`; 404 si el id no existe en el perfil; idempotente si ya estaba leída.
- `POST /read-all` → `{ updated: number, unreadCount: 0 }`.

El contador se calcula en el servidor para que la UI no dependa de contar una lista paginada. No se añade paginación en este cambio porque el historial está acotado a 200.

### 3. Emisión en un único punto

`notificationManager.create(io, profilePaths, payload)` guarda y emite `notification:new` a `profile:<id>`. La ruta no crea notificaciones (solo lee y marca), así que el único emisor es el watcher y cualquier servicio futuro llama al mismo helper. `io` se obtiene de `app.get('io')` en los servicios que ya lo reciben, o se pasa explícitamente.

Alternativa descartada: emitir desde cada ruta/servicio. Duplicaría la lógica de sala y permitiría olvidar la emisión.

### 4. Watcher por polling, no `fs.watch`

`services/docsWatcher.js` recorre cada `RUNLABQA_DOCS_WATCH_INTERVAL_MS` (default 20000, mínimo 5000) los perfiles de `profileManager.listProfiles()` y, por cada uno:

1. Lee `config.json`; si `notifications.enabled` es falso o `notifications.docs` es falso, omite.
2. Resuelve la raíz con `resolveDocsRoot({ projectPath, docsPath })`; si hay error, omite sin log ruidoso ni notificación.
3. Escanea con `scanMarkdownRoot(root, { origin: 'docs' })`.
4. Compara contra la línea base en memoria (`Map<profileId, Map<relativePath, mtimeMs>>`).
5. Primera pasada: guarda línea base sin notificar.
6. Archivos nuevos (o con `mtimeMs` distinto tras desaparecer): crea `docs_new`.
7. Reemplaza la línea base del perfil por la del ciclo.

Razones para polling: `fs.watch` recursivo varía por plataforma, puede perder eventos y genera ráfagas; el escaneo ya existe y está acotado (500 archivos, profundidad 12). El estado en memoria evita escribir un archivo extra; tras un reinicio se reestablece la línea base sin lluvia de avisos.

Alternativa descartada: `chokidar`/`fs.watch` como dependencia nueva. Añade superficie y no mejora de forma medible un directorio de documentación pequeño.

### 5. Configuración normalizada en un solo lugar

`normalizeNotificationsConfig(value)` vive en `notificationManager.js` y se usa desde `routes/config.js` y el watcher:

- Defaults: `{ enabled: false, docs: true, testFailures: true }`.
- `enabled: false` por defecto: activar avisos es una decisión explícita del usuario.
- En `POST /api/config`, si `notifications` está presente debe ser un objeto; cada campo presente debe ser booleano, si no se responde 400 con `field: 'notifications.<campo>'`. Los campos ausentes heredan del valor previo y, si no hay previo, del default.
- `notifications` se escribe solo cuando viene en el body, igual que `docsPath`/`testReportEnabled`.

También se añade el bloque a `DEFAULT_CONFIG` de `profileManager`, para que los perfiles nuevos nazcan con la forma completa.

### 6. UI: query única + socket, mutaciones optimistas

- `types/contract.ts`: `Notification`, `NotificationsResponse`, `NotificationsConfig` y `Config.notifications`.
- `lib/api.ts`: `notificationsApi.list()`, `.markRead(id)`, `.markAllRead()`.
- `hooks/use-socket.ts`: `onNotification(handler)` suscribe `notification:new`.
- `features/notifications/use-notifications.ts`: `useQuery(['notifications', profileId])` con `refetchInterval: 30000`; `onNotification` invalida la query del perfil activo; mutaciones con `onMutate` optimista y rollback en error.
- `components/notification-bell.tsx`: `Button` ghost con `Bell`, `Badge` destructivo posicionado en la esquina (oculto en 0, tope visual `99+`), `Popover` de ancho fijo y `ScrollArea` con altura máxima. Severidad → `Info` (info), `AlertTriangle` (warning), `XCircle` (error). No leídas con `bg-muted/50`.
- `header-tools.tsx`: el componente se inserta antes de `ThemeSwitch`, para que aparezca junto a la salud y el tema.
- Cada entrada no leída se marca con `PATCH` al hacer clic; "Marcar todas" usa `read-all` y se oculta/deshabilita sin pendientes.
- El popover se cierra o permanece abierto al marcar: se mantiene abierto para ver el resultado; el badge se recalcula desde la respuesta/optimista.

### 7. Ajustes dentro del formulario existente

`ConfigSection` ya tiene un formulario con `set('docsPath', …)` y guarda todo el `Config`. Se añade una `Card` "Notificaciones" (componente `notifications-section.tsx`) que recibe `form.notifications` y emite cambios por un setter; el guardado reutiliza `configApi.save`, sin endpoint nuevo. Así se evita duplicar estado y se cumple que los switches se persisten con el guardado del proyecto.

Alternativa descartada: endpoint `POST /api/notifications/config`. Duplica validación y crea dos fuentes de verdad para `config.json`.

### 8. Pruebas

- API (`node --test`): `notificationManager.test.js` (persistencia, límite, corrupción, aislamiento), `notifications.test.js` (GET/PATCH/read-all, 404, idempotencia), `docsWatcher.test.js` (línea base, archivo nuevo, deshabilitado, raíz inexistente) con `RUNLABQA_DATA_DIR` temporal como en `routes/features.test.js`, y ampliación de `routes/config.test.js` para validación de `notifications`.
- UI (Vitest + Testing Library): `notification-bell.test.tsx` (badge, popover, severidades, marcar todas, vacío), `notifications-section.test.tsx` (switches y guardado), y contrato/tipos si el proyecto ya prueba `contract.ts`.

## Risks / Trade-offs

- [Carrera de escritura entre watcher y marcado] → escrituras síncronas y atómicas sobre el mismo proceso; el volumen es bajo (≤200 entradas).
- [Polling con muchos perfiles y raíces grandes] → intervalo configurable y límites ya existentes de `scanMarkdownRoot`; se omite el perfil ante cualquier error.
- [Falsos positivos por copias/renombrados] → se notifica por ruta relativa nueva; un renombrado se percibe como documento nuevo, aceptable para el objetivo.
- [Reinicio de la API] → la línea base se reconstruye sin notificar; se pierden detecciones ocurridas durante la caída, aceptable en una herramienta LAN.
- [Notificaciones de otro perfil en la UI al cambiar rápido de perfil] → la clave de query incluye `profileId` y el socket re-join se gestiona en `useSocket`; no se reutiliza caché entre perfiles.
- [Crecimiento del archivo por perfil] → tope de 200 y descarte de las más antiguas.
- [El cambio cruza dos repos] → los artefactos viven en el root de la UI; las tareas distinguen explícitamente los archivos del repo `runlab-agrimpex-api`.

## Migration Plan

1. Desplegar API: la ruta y el watcher son aditivos; los perfiles sin `notifications.json` se tratan como lista vacía y los perfiles sin `notifications` usan defaults.
2. Desplegar UI: la campana funciona con lista vacía si la API aún no expone la ruta.
3. Rollback: detener el watcher y quitar el montaje de la ruta; los archivos `notifications.json` pueden quedarse sin efecto y no afectan al resto de la configuración.

## Open Questions

Ninguna que bloquee la implementación. La semántica exacta de `testFailures` se decidirá en el cambio que implemente la detección de fallos.

# Tasks

## 1. API: persistencia por perfil

- [x] 1.1 Añadir `notifications` a `profilePaths()` en `runlab-agrimpex-api/services/profileManager.js` (`profiles/<id>/notifications.json`) y verificarlo con `npm test` en la API.
- [x] 1.2 Añadir el bloque `notifications` a `DEFAULT_CONFIG` de `services/profileManager.js` con `{ enabled: false, docs: true, testFailures: true }` y verificar que un perfil nuevo incluye la clave en su `config.json` de prueba.
- [x] 1.3 Crear `services/notificationManager.js` con lectura tolerante, orden descendente, límite de 200, `create`, `markRead` y `markAllRead`, y verificar con `services/notificationManager.test.js` los casos de archivo ausente, JSON corrupto, límite e idempotencia.
- [x] 1.4 Implementar la emisión de `notification:new` a la sala `profile:<id>` en el mismo helper de creación y verificar en el test que solo se emite a la sala del perfil destinatario.

## 2. API: endpoints REST

- [x] 2.1 Crear `routes/notifications.js` con `GET /`, `PATCH /:id/read` y `POST /read-all`, usando `req.profile`, y verificar con `routes/notifications.test.js` las respuestas y el 404 de un id ajeno o inexistente.
- [x] 2.2 Montar `/api/notifications` en `server.js` después de `resolveProfile` y verificar con una petición real (o test de integración) que sin perfil resuelto responde 400 y con perfil responde la lista.
- [x] 2.3 Verificar aislamiento entre perfiles con dos directorios temporales en `routes/notifications.test.js` (lectura y marcado no cruzan datos).

## 3. API: configuración de notificaciones

- [x] 3.1 Implementar `normalizeNotificationsConfig` en `services/notificationManager.js` (defaults, booleanos y herencia de valores previos) y verificarlo con tests unitarios de cada campo.
- [x] 3.2 Aceptar y validar `notifications` en `POST /api/config` (`routes/config.js`), devolviendo 400 con `field` cuando el tipo es inválido, y verificar ampliando `routes/config.test.js`.
- [x] 3.3 Comprobar que un guardado parcial conserva los valores previos y que un guardado sin `notifications` no altera el bloque existente, con tests en `routes/config.test.js`.

## 4. API: watcher de documentación

- [x] 4.1 Crear `services/docsWatcher.js` con ciclo de polling, lectura de configuración por perfil, `resolveDocsRoot`/`scanMarkdownRoot`, línea base en memoria y omisión silenciosa ante configuración o raíz inválida.
- [x] 4.2 Crear `services/docsWatcher.test.js` para línea base inicial sin notificaciones, archivo `.md` nuevo que genera `docs_new`, y mismo archivo sin duplicados en ciclos posteriores.
- [x] 4.3 Cubrir en el test los casos `enabled: false`, `docs: false` y raíz inexistente, comprobando que no se crea ninguna notificación.
- [x] 4.4 Arrancar el watcher desde `server.js` con `io` y `RUNLABQA_DOCS_WATCH_INTERVAL_MS` (default 20000, mínimo 5000), y verificar que el proceso arranca y se detiene limpio en `shutdown()`.

## 5. UI: contrato, cliente API y socket

- [x] 5.1 Añadir `Notification`, `NotificationsResponse` y `NotificationsConfig` a `src/types/contract.ts`, incluyendo `notifications` en `Config`, y verificar que `npm run build` compila sin errores de tipos.
- [x] 5.2 Añadir `notificationsApi` (`list`, `markRead`, `markAllRead`) a `src/lib/api.ts` y verificar con un test de cliente que las rutas y métodos HTTP son los esperados.
- [x] 5.3 Añadir `onNotification` a `src/hooks/use-socket.ts` suscribiendo `notification:new`, y verificar con un test que el handler recibe el payload y se desuscribe al desmontar.

## 6. UI: estado de notificaciones

- [x] 6.1 Crear `src/features/notifications/use-notifications.ts` con `useQuery(['notifications', profileId])`, `refetchInterval` de 30 s e invalidación al recibir `notification:new`, verificando el cambio de perfil con un test que usa dos ids.
- [x] 6.2 Implementar las mutaciones optimistas de marcar una y marcar todas con rollback en error, y verificar con tests que el contador se actualiza y se restaura si la API falla.

## 7. UI: campana y popover

- [x] 7.1 Crear `src/components/notification-bell.tsx` con `Bell`, badge de no leídas (oculto en cero, tope `99+`), `Popover` y `ScrollArea`, y verificar con `notification-bell.test.tsx` los estados con y sin no leídas.
- [x] 7.2 Renderizar la lista con iconos `Info`/`AlertTriangle`/`XCircle` por severidad, `bg-muted/50` para no leídas, acción por entrada y botón "marcar todas", verificando orden, estilos y acciones en el test.
- [x] 7.3 Insertar `NotificationBell` en `src/components/layout/header-tools.tsx` antes de `ThemeSwitch` y verificar que aparece en el header de la app (test de render o revisión visual en `npm run dev`).

## 8. UI: configuración en Ajustes

- [x] 8.1 Crear `src/features/settings/components/notifications-section.tsx` con switches para `enabled`, `docs` y `testFailures` enlazados al formulario de `ConfigSection`, y verificar con un test que refleja el estado inicial y emite cambios.
- [x] 8.2 Integrar la sección en `config-section.tsx` (Ajustes > Proyecto) y verificar que el guardado envía `notifications` y muestra el resultado de `configApi.save`, con test de guardado y de error.

## 9. Integración

- [x] 9.1 Ejecutar `npm test` en `runlab-agrimpex-api` y `npm test` + `npm run build` en `runlab-agrimpex-ui`, verificando que toda la suite y el build pasan.
- [x] 9.2 Verificar el flujo manual end-to-end: activar notificaciones y `docs`, crear un `.md` en la raíz de docs, comprobar badge, popover y `notification:new` en el cliente, marcar todas y confirmar el contador en cero.

## Workflow follow-up

- Archivar el cambio cuando la implementación y la verificación estén completas.
- Revisar que los artefactos archivados reflejen las capacidades `notifications` y `notification-center`.

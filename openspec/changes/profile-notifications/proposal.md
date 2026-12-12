# Proposal

## Why

Hoy el dashboard no avisa al usuario de eventos relevantes del perfil (por ejemplo, la aparición de documentación nueva) fuera de la pantalla en la que está trabajando. Sin un canal de avisos por perfil, el usuario debe revisar manualmente cada sección y puede pasar por alto cambios del proyecto. El proyecto ya cuenta con perfiles, salas Socket.io `profile:<id>` y persistencia en filesystem, por lo que se puede resolver sin introducir una base de datos.

## What Changes

- Nuevo almacenamiento por perfil en `profiles/<id>/notifications.json` (leer, escribir, normalizar y limitar el historial), sin base de datos.
- Nuevos endpoints REST scopeados al perfil activo: `GET /api/notifications`, `PATCH /api/notifications/:id/read` y `POST /api/notifications/read-all`.
- Emisión del evento Socket.io `notification:new` a la sala `profile:<id>` al crear una notificación.
- Nuevo watcher de documentación que escanea la raíz de docs del perfil (`docsPath` o `<projectPath>/docs`), detecta archivos `.md` nuevos y genera una notificación `docs_new` cuando la configuración lo permite.
- `config.json` del perfil acepta un objeto `notifications: { enabled, docs, testFailures }`, validado y normalizado por la API, con defaults seguros.
- UI de Ajustes > Proyecto: sección "Notificaciones" con switches para habilitar las alertas y sus fuentes (`docs`, `testFailures`).
- UI de cabecera: `NotificationBell` con icono `Bell`, badge de no leídas y popover con lista, severidades, fondo para no leídas y acción "marcar todas como leídas". Los datos se mantienen al día por polling de TanStack Query y por el evento `notification:new`.

## Capabilities

### New Capabilities

- `notifications`: almacenamiento por perfil, contrato REST de lectura/marcado, entrega en tiempo real por sala de perfil, detección de documentación nueva y gating por configuración del perfil.
- `notification-center`: campana de cabecera con badge, popover de notificaciones, estados de leídas/no leídas y switches de configuración de notificaciones en Ajustes.

### Modified Capabilities

<!-- Ninguna: no existen specs previas de notificaciones ni de ajustes que cambien sus requisitos. -->

## Impact

- Backend `runlab-agrimpex-api`: `server.js`, `services/notificationManager.js` (nuevo), `services/docsWatcher.js` (nuevo), `routes/notifications.js` (nuevo), `routes/config.js`, `services/profileManager.js`.
- Frontend `runlab-agrimpex-ui`: `src/types/contract.ts`, `src/lib/api.ts`, `src/hooks/use-socket.ts`, `src/components/notification-bell.tsx` (nuevo), `src/components/layout/header-tools.tsx`, `src/features/settings/components/config-section.tsx` y una sección de notificaciones nueva.
- Persistencia: un archivo JSON adicional por perfil; sin migraciones destructivas ni dependencias nuevas.
- Eventos: nuevo evento Socket.io `notification:new` dentro de la sala `profile:<id>` existente.
- No se modifica el contrato de ejecución de tests ni los endpoints existentes.

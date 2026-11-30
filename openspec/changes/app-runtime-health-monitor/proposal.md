# Proposal

## Why

Una corrida Playwright puede elegirse correctamente y aun así fallar porque las aplicaciones bajo prueba no están levantadas. Hoy `projectPath` apunta al kit Playwright, pero no hay seguimiento periódico de `agrimpex-backoffice` ni de `agrimpex-api-ng`, ni forma automática de mostrar su disponibilidad.

## What Changes

- Añadir configuración explícita por perfil de `runtimeApps`: `id`, `name`, `cwd`, `healthUrl`, `startCommand`, `autoStart` y estado gestionado.
- Incluir por defecto, cuando el perfil use el kit profesional, aplicaciones `agrimpex-backoffice` (`https://localhost:5000`) y `agrimpex-api-ng` (`https://127.0.0.1:8990`), sin mezclarlas con los proyectos Playwright `chromium`, `inbond`, `air-freight`, `logistic`.
- Añadir un worker en segundo plano que comprueba periódicamente las apps bajo prueba, sin bloquear `scheduler`, sin solapar comprobaciones, con timeout, backoff y eventos sólo al cambiar estado.
- Exponer `GET /api/runtime/apps/status`, `POST /api/runtime/apps/check`, `POST /api/runtime/apps/:id/start`, `POST /api/runtime/apps/:id/stop`, `POST /api/runtime/apps/start-all` y `POST /api/runtime/apps/stop-all`.
- Emitir `runtime:apps-status` a la sala `profile:<id>`.
- Actualizar automáticamente un badge separado `Proyecto(s) especificado(s) / aplicaciones en ejecución`, con estados `running`, `starting`, `down`, `unknown`, `not-configured`.
- Añadir `autoStart` opcional por app, desactivado por defecto; si está activo, arrancar sólo procesos gestionados por RunLab y esperar salud antes de ejecutar.
- Añadir `waitForApps` opcional por corrida/programación, desactivado por defecto. Con `autoStart`, una petición puede levantar apps y esperar; sin auto-start, puede mostrar aviso o rechazar según `requireApps`, sin cambiar el comportamiento actual por defecto.
- Añadir `startCommand` como argv sin shell, `cwd`, logs persistentes, lock anti-arranque-duplicado, `stop` sólo para procesos iniciados por el worker, y ningún auto-start en producción sin permiso explícito.
- Actualizar `/env`, controles de corrida y formularios de programación para mostrar/configurar el estado y acciones.

## Capabilities

### New Capabilities
- `app-runtime-health`: readiness periódica de aplicaciones bajo prueba, API, eventos, auto-start seguro y badge.

### Modified Capabilities

Ninguna.

## Impact

- **API:** `server.js`, `services/appRuntimeMonitor.js`, `routes/runtimeApps.js`, `routes/config.js`, `services/scheduler.js`, `services/testControl.js`, `swagger.js`.
- **UI:** `src/features/environment/`, `src/features/execution/`, `src/features/schedules/`, `src/hooks/use-socket.ts`, `src/types/contract.ts`, `src/lib/api.ts`.
- **Dependencias:** ninguna nueva; Node `http/https`, `child_process`, `fs`, `path`.
- **Compatibilidad:** no cambia la semántica de proyectos Playwright ni exige `waitForApps`, `autoStart` o `requireApps` por defecto. `GET /api/runtime/apps/status` es aditivo.
- **Seguridad:** no se exponen secretos, no se usa shell, no se arrancan procesos por polling, no se paran servicios no gestionados y el TLS local se configura sin afectar TLS global.

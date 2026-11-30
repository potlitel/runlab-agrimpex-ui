# Tasks

## 1. Configuración y contrato

- [x] 1.1 Añadir `runtimeApps` por perfil (`id`, `name`, `cwd`, `healthUrl`, `startCommand`, `autoStart`, `healthExpected`, `startTimeoutMs`, `stopCommand`) y defaults seguros; verificar con tests de configuración que `autoStart=false`, `waitForApps=false`, `requireApps=false` y `runtimeApps=[]` no rompen perfiles antiguos.
- [x] 1.2 Preservar `runtimeApps` en `POST /api/config`, no exponer secretos y no inferir apps sólo desde `projectPath`/README; verificar con test de ida y vuelta por `/api/config`.
- [x] 1.3 Verificar `healthUrl` para apps `agrimpex-backoffice` y `agrimpex-api-ng`, distinguir scheme `http` vs `https`, puerto `5000`, `8990`, `localhost`, `127.0.0.1`, y rechazar URLs no HTTP(S); verificar con tests de normalización.
- [x] 1.4 Definir `RuntimeApp`, `RuntimeAppStatus`, `RuntimeAppsSnapshot`, `RuntimeAppsActionResult`, `healthExpected`, `managed`, `pid`, `lastError`, `checkedAt`, `lastRunningAt`, `source`; verificar `tsc -b` y contrato UI/API.

## 2. Worker de readiness

- [x] 2.1 Implementar `checkApp` con `http/https`, `AbortController`, timeout, `healthExpected=http|2xx|json`, no body retransmitido, connection refused/timeout/DNS -> `down`, HTTPS local autofirmado scoped; verificar con tests de servidor HTTP/HTTPS, 401/404, 2xx, timeout, TLS y redacción.
- [x] 2.2 Implementar `services/appRuntimeMonitor.js` con estado por perfil/app, `not-configured`, `unknown`, `starting`, `running`, `down`, `allRunning`, `allConfigured`, `checkedAt`, backoff, sin solapamiento, `Promise.allSettled`, `check()` manual, `start/stop/close`; verificar con tests fake timers y apps múltiples.
- [x] 2.3 Emitir sólo si cambian campos públicos relevantes; verificar `runtime:apps-status`, snapshot equivalente a GET, no evento redundante y no mezcla entre perfiles.
- [x] 2.4 Resolver apps en workstation remota: no asumir `localhost`, no auto-start remoto sin permiso, `unknown` si agente no ve app; verificar con test de perfil remoto/agente offline.
- [x] 2.5 Iniciar worker con API y limpiar intervalos/requests al cerrar; verificar que `scheduler` sigue independiente y no se bloquea.

## 3. API aditiva y Socket.io

- [x] 3.1 Exponer `GET /api/runtime/apps/status`, `POST /api/runtime/apps/check`, `POST /api/runtime/apps/check/:id`, `POST /api/runtime/apps/:id/start`, `POST /api/runtime/apps/:id/stop`, `POST /api/runtime/apps/start-all`, `POST /api/runtime/apps/stop-all`, scoped por `resolveProfile`; verificar con tests HTTP status `200/400/404/409/500`.
- [x] 3.2 Garantizar `GET status` sin side effects, `start` no por polling, start unknown `404`, stop externo no-op/conflict, `start-all/stop-all` resultados por id; verificar con tests.
- [x] 3.3 Emitir `runtime:apps-status` a `profile:<profileId>` y soportar `profile:join`; verificar reconstrucción con GET + eventos y cambio `activeProfileId`.
- [x] 3.4 Documentar Swagger `/api/runtime/apps/*`, `runtime:apps-status`, campos públicos sanitizados; verificar test que contrato no incluye `env`, tokens ni secretos.

## 4. Auto-start seguro

- [x] 4.1 Implementar `start` con `spawn/execFile` argv `shell=false`, `cwd` canonicalizado, `cmd` allowlist, sin shell injection, sin secretos en args/log/output; verificar con tests de `;`, `&&`, `|`, `$()`, backticks, rutas `..`, comandos no permitidos.
- [x] 4.2 Añadir `starting`, lock anti-arranque-duplicado, PID/ownership `managed`, `startTimeoutMs`, backoff, wait-for-health, no restart apps no gestionadas, no start por tick; verificar con test que dos `start` concurrentes sólo crean un proceso.
- [x] 4.3 Persistir logs `runtime-apps/<id>.log`, redactar secretos, limpiar child/interval en `stop/close`; verificar con test de proceso fallido y shutdown.
- [x] 4.4 `stop` sólo proceso `managed=true`; no `kill` por nombre/puerto; `stopCommand` opcional sin shell; no parar apps externas; verificar con test.
- [x] 4.5 Bloquear auto-start en producción sin permiso explícito; verificar con test `NODE_ENV=production`.
- [ ] 4.6 Verificar `make serve` vs Docker y `agrimpex-api-ng make serve`/Symfony `unserve` antes de marcar gestión segura; no implementar si no hay ownership. Documentar `managed=false` cuando el comando daemoniza.

## 5. Integración con ejecución y programaciones

- [x] 5.1 Añadir `waitForApps`, `requireApps`, `autoStart` por ejecución; con `waitForApps=true`, `ensureAppsReady` antes de `testControl.run`; sin `waitForApps`, comportamiento actual; verificar con tests `allRunning=false/true`, timeout, auto-start.
- [x] 5.2 `requireApps=true` rechaza sin disparar `testControl.run`; `requireApps=false` sólo avisa; no alterar `project`, `grep`, `workers`, selección; verificar con test que inspecciona context.
- [x] 5.3 Aplicar misma lógica en `scheduler.trigger`, aceptar/sanitizar campos en `routes/schedules.js`, no interferir con `project/__project`, `grep/__grep`, `workers/__workers`; verificar con test scheduler y `schedules`.
- [x] 5.4 Emitir warning/evento `runtime:apps-status` sin sustituir `execution:warning`; verificar con test de ejecución manual y programada.

## 6. UI

- [x] 6.1 Añadir tipos `RuntimeApp*`, `runtimeApi`, `useRuntimeApps`, `onRuntimeAppsStatus`; query snapshot + evento, filtro `profileId`, cambio de perfil; verificar con tests `vitest`.
- [x] 6.2 En `/env`, separar `Proyecto(s) especificado(s)` Playwright de `Proyecto(s) especificado(s) / aplicaciones en ejecución`, mostrar `0/2`, `1/2`, `2/2`, nombres, estado, `healthUrl`, `managed`, `lastError`, `Comprobar`, `Levantar`, `Detener`; verificar con tests.
- [x] 6.3 En controles de corrida, no confundir `Ninguno; no se ejecuta ningún proyecto` con apps caídas; apps `2/2` no habilita ejecución sin `project`; verificar con tests.
- [ ] 6.4 Configurar `runtimeApps`, `autoStart`, `waitForApps`, `requireApps`; no permitir shell/secretos; verificar payload `/api/config`.
- [x] 6.5 Exponer `waitForApps`, `requireApps`, `autoStart` en formulario/`POST /api/schedules` sin romper campos `project/grep/workers`; verificar con tests `ScheduleFormDialog`.
- [ ] 6.6 Actualizar `/env`, `/tests`, programaciones sin romper `projectPath`, `tree.projects`, `Proyecto(s) especificado(s)`, `No se ejecutan`, `CatalogLoading`, `ProjectContextCard`; verificar con tests existentes.

## 7. Verificación integral

- [ ] 7.1 `node --test` API; `npm run build`, `npm run lint`, `npm run test` UI; verificar también Swagger y sin regresiones en `project-aware-test-execution`.
- [ ] 7.2 Deploy API antes que UI; verificar perfil `Perfil 1 - potlitel`, `projectPath=/home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional`, `agrimpex-backoffice` + `agrimpex-api-ng`, `http/https` real, no secretos, `:3002/env`, `:3001/api/runtime/apps/status`.
- [ ] 7.3 Verificar en `:3002` `0/2 -> 2/2`, evento automático sin polling explícito, `Ninguno; no se ejecuta ningún proyecto` no confundido con apps caídas; no marcar completado sin verificación real.
- [ ] 7.4 Verificar `waitForApps`, `autoStart`, `requireApps`, `stop` no toca externos, programación `waitForApps=true`, `autoStart=true`, `requireApps=true`, `project/grep/workers` preservados; no marcar completado sin verificación real.

## Workflow follow-up

- Archivar el change sólo tras review y verificación integral.
- Requisitos sin resolver antes de aplicar: confirmar scheme `agrimpex-api-ng`, health endpoint real, `make serve` vs Docker, permisos `start/stop`, allowlist `startCommand`, y política producción `autoStart`.

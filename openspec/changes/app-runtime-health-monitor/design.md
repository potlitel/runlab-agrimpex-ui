# Design

## Context

Ver `proposal.md` y `specs/app-runtime-health/spec.md`.

El API ya tiene `resolveProfile`, `req.profile.config`, Socket.io por sala `profile:<id>`, `scheduler.start(io)` y `testControl.run`. `scheduler` usa `setInterval(tick, 20000)` y no bloquea por `isRunning`/`isRemoteRunning`; no debe acoplarse al nuevo worker.

`projectPath` del perfil apunta al kit Playwright. `tree.projects`, poblado por `/tests/collect`, contiene proyectos Playwright (`chromium`, `inbond`, `air-freight`, `logistic`). En el kit profesional observado, las apps bajo prueba son `agrimpex-backoffice` (`https://localhost:5000`) y `agrimpex-api-ng` (`http://127.0.0.1:8990` según `.env.test`, con documentación `https`). No hay un `/api/health` propio verificado en `agrimpex-api-ng`. `POST /api/config` hoy reconstruye configuración y debe conservar `runtimeApps`.

La UI ya tiene `/env`, `Proyecto(s) especificado(s)`, `useSocket`, `use-execution`, `schedule-form-dialog`, `useSchedules`. `ProjectContextCard` muestra `projectPath` y `tree.projects`, pero no readiness.

## Goals / Non-Goals

**Goals:**

- Readiness separada de proyectos Playwright.
- Worker no bloqueante, por perfil, con estados auditables.
- API + Socket.io aditivos.
- Auto-start opt-in, seguro y gestionado.
- Integración opt-in con ejecución manual y scheduler.
- UI actualiza badge automáticamente.
- Sin secretos ni procesos externos tocados.

**Non-Goals:**

- No arrancar apps por defecto.
- No crear proyectos Playwright ni inferir `project` apps.
- No convertir `scheduler` en worker de apps.
- No shell arbitrario.
- No matar servicios no gestionados.
- No garantizar `globalSetup` autenticación; readiness no implica login correcto.
- No implementar Docker compose para apps en este change; se permite `startCommand` explícito.

## Decisions

### 1. `runtimeApps` explícito por perfil

```json
{
  "runtimeApps": [
    {
      "id": "agrimpex-backoffice",
      "name": "Agrimpex Backoffice",
      "cwd": "/home/.../agrimpex-backoffice",
      "healthUrl": "https://localhost:5000",
      "startCommand": ["make", "serve"],
      "autoStart": false,
      "healthExpected": "http",
      "startTimeoutMs": 60000,
      "stopCommand": null
    }
  ]
}
```

`projectPath` no crea entradas por sí solo. Se puede incluir defaults sólo si `cwd` existe y `healthUrl` está verificado. El scheme debe respetarse; no convertir silenciosamente `http` en `https`. `agrimpex-api-ng` debe usar URL exacta del perfil. Para HTTPS local, usar un agente scoped con `rejectUnauthorized=false`, no `NODE_TLS_REJECT_UNAUTHORIZED=0`.

**Alternativa descartada:** inferir apps desde README o `.env`. Frágil y mezcla secretos.

### 2. Health = readiness configurable, no salud funcional garantizada

`checkApp` hace request HTTP(S) con `AbortController`. `healthExpected=http` (default) marca `running` ante cualquier respuesta HTTP válida, incluso 401/404. `healthExpected=2xx` exige 200-299. `healthExpected=json` permite validador mínimo configurado. Connection refused/timeout/DNS -> `down`. No se lee ni retransmite body. Un servidor TCP sin HTTP válido no es `running`. `unknown` para no visibilidad (p. ej. agente remoto). `not-configured` para datos incompletos.

**Alternativa descartada:** TCP connect only. No prueba HTTP. `/api/health` obligatorio. No hay endpoint verificado en ambas apps.

### 3. Worker separado

`services/appRuntimeMonitor.js`, `start(io)` al arrancar API. Por perfil y app:

```text
Map<profileId, Map<appId, RuntimeAppState>>
```

Cada app tiene `runningCheck`, `starting`, `nextCheckAt`, `failureCount`, `child`. Intervalo default 5 s; timeout 2 s; backoff capped. `tick` no solapa, `check(profileId, appId?)` inmediato. `Promise.allSettled` entre apps. Estado público comparado para emitir sólo cambios. `stop`/`close` limpia intervalos y aborta requests. Cambio de perfil no comparte maps.

**Alternativa descartada:** reutilizar `scheduler`. Mezclaría cadencia de tests y apps y riesgo de scheduler no disparar.

### 4. `scheduler` sigue independiente

No cambiar `scheduler` en este change salvo integración `waitForApps`. El worker tiene intervalo propio. `scheduler` actualmente usa 20 s; no alterar su periodicidad.

### 5. API aditiva

Montar `routes/runtimeApps.js` tras `resolveProfile`, sin feature flag obligatorio. Nombres propuestos. `GET status` no causa side effects. `POST check` no auto-start salvo parámetro explícito. `start`/`stop` son acciones; no automáticas por GET. `POST /api/config` conserva `runtimeApps`. Swagger documenta `RuntimeApp`, `RuntimeAppStatus`, `RuntimeAppsSnapshot`, `RuntimeAppsActionResult`. No incluir `env`, `startCommand` con secretos ni `cwd` si política de salida lo prohíbe; `startCommand` puede mostrarse sanitizado pero no es necesario.

### 6. Socket

`runtime:apps-status`, snapshot `profile:<id>`. La UI filtra `profileId`, solicita snapshot al conectar/cambiar perfil y no hace polling obligatorio. El evento es independiente de `execution:*`, `scheduler`, `test:*`. No mezclar con `/api/health` del propio RunLab.

### 7. Auto-start

`autoStart=false`. Sólo `start` explícito o `waitForApps+autoStart`. No start en `GET`, no restart loops. `startCommand` es array argv `[cmd,...args]`, no shell. `cwd` canonicalizado y dentro de ruta permitida; `cmd` allowlist configurable. `spawn(cmd,args,{cwd,shell:false,detached:true,stdio:['ignore', log, log]})`. `execFile` para `make`. Windows requiere resolver `.cmd`, no usar shell. Logs en `reports/runtime-apps/<id>.log` o `data/runtime-apps`, redactados. `lock` atómico por app y PID file. Timeout kill sólo proceso grupo propio. `NODE_ENV=production` bloquea auto-start salvo permiso explícito. No propagar tokens en args; usar env interno, no output. `stop` sólo `managed=true`. `stopCommand` opcional pero igualmente sin shell. No `kill` por nombre/puerto. Symfony `make serve` ya daemoniza; marcar `managed=false` si no es child propio o adaptar `unserve`. 

**Alternativa descartada:** `spawn(...,{shell:true})`. Injection. Docker compose. Más peso.

### 8. Integración opcional

`waitForApps=false`, `autoStart`, `requireApps=false`. Antes de `testControl.run` y `scheduler.trigger`, si `waitForApps`, `ensureAppsReady`. `autoStart` arranca apps down. `requireApps` aborta si `allRunning=false`. Sin `waitForApps`, no check bloqueante. Warning event `runtime:apps-status`; no reemplaza `execution:warning`. No alterar `project`, `grep`, `workers`. Si `allRunning=true` no implica `project`.

### 9. UI

`/env`: sección separada `Proyecto(s) especificado(s) / aplicaciones en ejecución`. No mezclar `tree.projects`. Acciones `Comprobar`, `Levantar`, `Detener`. `RunControls` y `ScheduleFormDialog` pueden exponer `waitForApps`, `requireApps`; auto-start per app en `/env`. `Ninguno; no se ejecuta ningún proyecto` sólo `--project`. `useRuntimeApps` React Query + socket.

### 10. Remote workstation

Si `workstationId` remoto, health/start debe ejecutarse en host donde están las apps. Sin agente con visibilidad, `unknown`. No asumir que `localhost` API == `localhost` apps. No auto-start remoto sin perfil explícito y agente. `agentRegistry` no cambia.

## Risks / Trade-offs

- **[Health no funcional]** → `healthExpected=2xx/json`, `waitForApps`, no reemplazar `globalSetup`.
- **[HTTPS local]** → agente scoped `rejectUnauthorized=false`, no `NODE_TLS_REJECT_UNAUTHORIZED`.
- **[scheme `http` vs `https`]** → no normalizar, mostrar error.
- **[Auto-start duplica procesos]** → lock, PID, no restart externo, backoff.
- **[Procesos `make serve` daemonizan]** → `managed=false` si no child propio, `stopCommand` sólo gestionado.
- **[Producción]** → opt-in, permiso, allowlist, no auto-start por defecto.
- **[Secretos]** → no env/body en output/log, redacción.
- **[Remote]** → `unknown`, definir host.
- **[Carga]** → intervalo, timeout, no solapamiento, eventos sólo cambios.
- **[Rollback]** → campos aditivos; desactivar worker y no emitir; no tocar procesos si `managed=false`; contenedores sin cambios API no reciben eventos.

## Migration Plan

1. Deploy API antes que UI; worker no rompe si `runtimeApps` ausente.
2. `runtimeApps=[]` default; no auto-start.
3. Añadir apps explícitas en perfil `Perfil 1 - potlitel`, verificar `healthUrl` `https`.
4. Sin `waitForApps`, comportamiento actual.
5. `autoStart` luego explícito.
6. `waitForApps`, `requireApps`, `autoStart`.
7. Preservar `runtimeApps` en `POST /api/config`.
8. UI usa nuevos campos sólo si API responde.
9. Rollback: `autoStart=false`, `waitForApps=false`, `requireApps=false`, apagar worker, no detener apps externas.

## Open Questions

- **Scheme de `agrimpex-api-ng`**: confirmar `https://127.0.0.1:8990` vs `http://127.0.0.1:8990`; actual `.env.test` usa `http`, docs `https`.
- **Health real de `agrimpex-api-ng`**: no hay `/api/health` verificado; default `http`, `2xx/json` sólo con endpoint real.
- **`make serve` vs Docker**: no hay compose común; no decidir hasta implementar auto-start.
- **Permisos `start`/`stop`**: reusar policy API; no definir aquí.
- **Allowlist `startCommand`**: definir lista producto; sin shell.

# Spec Delta

## Purpose

Define la disponibilidad observable de las aplicaciones bajo prueba, independientemente de los proyectos Playwright, para informar a la interfaz y, opcionalmente, preparar su arranque antes de una corrida.

## ADDED Requirements

### Requirement: Configuración explícita de aplicaciones bajo prueba

Cada perfil SHALL poder declarar `runtimeApps` con `id`, `name`, `cwd`, `healthUrl`, `startCommand`, `autoStart`, `healthExpected` y `startTimeoutMs`. `projectPath` del kit Playwright SHALL NOT implicar automáticamente una app bajo prueba. Las apps `agrimpex-backoffice` y `agrimpex-api-ng` SHALL ser entradas explícitas o derivadas sólo cuando existan rutas verificadas.

#### Scenario: Perfil con dos apps bajo prueba

- **WHEN** el perfil configura `agrimpex-backoffice` con `https://localhost:5000` y `agrimpex-api-ng` con `https://127.0.0.1:8990`
- **THEN** el monitor comprueba esas dos apps y no confunde `projectPath`, `chromium`, `inbond`, `air-freight` ni `logistic` con apps bajo prueba

#### Scenario: Perfil sin apps configuradas

- **WHEN** `runtimeApps` está vacío o ausente
- **THEN** el estado es `not-configured`, no se intenta inferir apps desde el README del kit y no se rompe la ejecución Playwright existente

### Requirement: Comprobación periódica sin solapamiento

El sistema SHALL comprobar readiness periódicamente con intervalo configurable, timeout, backoff en fallos y AbortController. SHALL NOT solapar comprobaciones para la misma app. Una comprobación manual SHALL estar disponible sin esperar al siguiente tick. Los eventos SHALL emitirse sólo si cambia estado o cambia información pública relevante.

#### Scenario: App aparece en ejecución

- **WHEN** una comprobación anterior era `down` y la app responde dentro del timeout
- **THEN** el estado pasa a `running`, `checkedAt` se actualiza y se emite `runtime:apps-status`

#### Scenario: Comprobación lenta

- **WHEN** una app no responde antes del timeout
- **THEN** la comprobación termina en `down`, no queda pendiente y no impide verificar las demás apps

#### Scenario: Sin cambios

- **WHEN** un tick periódico no cambia ningún campo público de estado
- **THEN** no se emite un evento redundante; `checkedAt` interno puede actualizarse según contrato

### Requirement: Semántica de salud del endpoint

La URL `healthUrl` SHALL usar scheme `http` o `https`, host y puerto exactos. Por defecto una respuesta HTTP válida SHALL indicar servidor `running`; si el contrato requiere salud real, `healthExpected` SHALL poder exigir status 2xx o una respuesta JSON mínima. Connection refused, timeout o DNS fallido SHALL indicar `down`. TLS local SHALL permitir certificados autofirmados sólo para esa request y sin desactivar TLS global. SHALL NOT exponer cuerpos con secretos.

#### Scenario: Servidor responde 401 o 404

- **WHEN** `healthExpected=http` y la app responde 401 o 404 dentro del timeout
- **THEN** se considera `running`; si se configura `healthExpected=2xx`, esas respuestas NO se consideran saludables

#### Scenario: HTTPS con certificado local autofirmado

- **WHEN** `healthUrl` usa `https://localhost` o `https://127.0.0.1` con certificado local
- **THEN** la request puede aceptar ese certificado sin cambiar configuración TLS global ni exponer credenciales

#### Scenario: Scheme o URL no permitida

- **WHEN** `healthUrl` no es HTTP(S) válida o apunta a una URL no permitida por política
- **THEN** la app queda `not-configured` o `unknown`, no se realiza la request y se devuelve error accionable

### Requirement: Estados públicos por aplicación

Cada app SHALL exponer `status`, `checkedAt`, `lastRunningAt`, `lastError`, `healthUrl`, `managed`, `pid` opcional y `source`. Los estados SHALL incluir `running`, `starting`, `down`, `unknown`, `not-configured`. `lastError` SHALL estar sanitizado. SHALL NOT incluir variables de entorno, tokens ni credenciales.

#### Scenario: App no configurada

- **WHEN** una app no tiene `healthUrl` o no se puede resolver `cwd`
- **THEN** `status=not-configured`, `managed=false`, `lastError` explica qué falta sin revelar valores secretos

#### Scenario: App caída gestionada

- **WHEN** un proceso iniciado por RunLab termina inesperadamente
- **THEN** `status=down`, `managed` refleja el proceso, `lastError` incluye causa sanitizada y no se marca `running`

### Requirement: API aditiva de runtime

El sistema SHALL exponer `GET /api/runtime/apps/status`, `POST /api/runtime/apps/check`, `POST /api/runtime/apps/:id/start`, `POST /api/runtime/apps/:id/stop`, `POST /api/runtime/apps/start-all`, `POST /api/runtime/apps/stop-all`. `GET status` SHALL incluir `profileId`, `checkedAt`, `allRunning`, `allConfigured`, `apps`. Los endpoints SHALL estar scoped por perfil y no SHALL alterar proyectos Playwright ni el catálogo.

#### Scenario: Consultar estado

- **WHEN** el cliente hace `GET /api/runtime/apps/status`
- **THEN** recibe snapshot JSON sin ejecutar acciones de arranque y sin procesar Playwright

#### Scenario: Comprobar ahora

- **WHEN** el cliente hace `POST /api/runtime/apps/check` o `POST /api/runtime/apps/check/:id`
- **THEN** el sistema ejecuta comprobaciones inmediatas y devuelve snapshot actualizado

#### Scenario: Start de app desconocida

- **WHEN** se pide `start` para un `id` no configurado
- **THEN** responde `404`, no ejecuta comandos y no crea procesos

### Requirement: Eventos en tiempo real

El sistema SHALL emitir `runtime:apps-status` a `profile:<profileId>` con snapshot equivalente al endpoint. Un cliente SHALL poder reconstruir estado sólo con `GET status` o sólo con eventos. Cambio de perfil SHALL reiniciar suscripción y no mezclar estado entre perfiles.

#### Scenario: Cambio automático

- **WHEN** una app pasa de `down` a `starting` o `running`
- **THEN** la UI recibe evento sin polling explícito adicional y actualiza badge automáticamente

#### Scenario: Cambio de perfil

- **WHEN** el usuario cambia `activeProfileId`
- **THEN** se ignoran eventos de perfiles no activos y se solicita snapshot del perfil actual

### Requirement: Auto-start seguro opcional

`autoStart` SHALL ser `false` por defecto. Si se activa, el worker SHALL iniciar sólo procesos configurados, sin shell injection, con `execFile/spawn` argv, `cwd` verificado, logs persistentes, redacción de secretos, lock anti-arranque-duplicado, `startTimeoutMs`, backoff y wait-for-health. SHALL NOT arrancar por cada tick, no SHALL reiniciar apps no gestionadas y no SHALL auto-start en producción sin permiso explícito.

#### Scenario: App ya en ejecución no gestionada

- **WHEN** `healthUrl` responde pero el proceso no fue iniciado por RunLab
- **THEN** `status=running`, `managed=false`, no se arranca otro proceso y no se permite `stop` sobre él

#### Scenario: Auto-start activado

- **WHEN** `autoStart=true`, la app está `down` y no hay otro arranque en curso
- **THEN** pasa a `starting`, ejecuta `startCommand`, espera health con timeout, pasa a `running` o `down`, sin duplicar procesos

#### Scenario: Auto-start desactivado

- **WHEN** `autoStart=false` y la app está `down`
- **THEN** se informa `down`; no se ejecuta `startCommand`

### Requirement: Acciones start/stop explícitas

`start` SHALL iniciar sólo si app está `down`, `stop` SHALL detener sólo proceso `managed=true`. `start-all`/`stop-all` SHALL operar por app independientemente y devolver resultados por id. `stop` SHALL no tocar servicios iniciados fuera de RunLab. Acciones SHALL requerir permiso según política del producto.

#### Scenario: Stop de servicio externo

- **WHEN** la app está `running` pero `managed=false`
- **THEN** `stop` responde conflicto/no-op y no mata procesos externos

#### Scenario: Stop-all parcial

- **WHEN** una app gestionada se detiene pero otra no
- **THEN** respuesta incluye `ok` por app y resumen parcial, sin ocultar fallos

### Requirement: Integración opcional con ejecuciones y programaciones

`waitForApps` SHALL ser `false` por defecto. Con `waitForApps=true`, antes de `testControl.run` el sistema SHALL esperar `allRunning`. Si `autoStart=true`, puede iniciar apps primero. `requireApps=true` SHALL rechazar la ejecución con error accionable si `allRunning=false`; sin `requireApps`, sólo avisa. Este comportamiento SHALL aplicarse igual a ejecución manual y a `scheduler.trigger`, sin alterar `project`, `grep`, `workers` ni selección.

#### Scenario: Apps no listas sin requisito

- **WHEN** `waitForApps=false` o `allRunning=false` y `requireApps=false`
- **THEN** la ejecución sigue como hoy y el reporte puede reflejar fallos de test

#### Scenario: Apps no listas con requisito

- **WHEN** `waitForApps=true`, `requireApps=true` y `allRunning=false` tras timeout
- **THEN** no se dispara `testControl.run`, respuesta/programación indica apps no listas

#### Scenario: Programación con auto-start

- **WHEN** una programación usa `waitForApps=true`, `autoStart=true` y `requireApps=true`
- **THEN** se intenta auto-start, se espera readiness y se ejecuta con mismo `project`, `grep`, `workers`

### Requirement: Presentación clara separada de proyectos Playwright

La UI SHALL mostrar `Proyecto(s) especificado(s)` para proyectos Playwright y `aplicaciones en ejecución` para apps bajo prueba, con badge exacto `Proyecto(s) especificado(s) / aplicaciones en ejecución` si se usa texto combinado. `Ninguno; no se ejecuta ningún proyecto` SHALL referirse sólo a `--project`, no a apps caídas. La UI SHALL mostrar `0/2`, `1/2`, `2/2`, nombres, estado y acciones `Comprobar`, `Levantar`, `Detener`, sin ocultar proyectos Playwright.

#### Scenario: Playwright elegido pero apps caídas

- **WHEN** hay proyecto Playwright `inbond` elegido pero `allRunning=false`
- **THEN** `Proyecto(s) especificado(s)` muestra `inbond`, `No se ejecutan` lista otros Playwright projects y `aplicaciones en ejecución` muestra `0/2`; no se mezclan

#### Scenario: Apps en ejecución sin proyecto Playwright

- **WHEN** `allRunning=true` pero no hay proyecto Playwright elegido
- **THEN** apps se muestran `2/2`, pero ejecución no inicia por falta de `project`

### Requirement: Seguridad y compatibilidad

El worker SHALL no modificar `.env`, no imprimir secretos, no usar shell, no montar sockets, no elevar privilegios, no auto-start en producción sin permiso, no borrar procesos ajenos, no bloquear `scheduler`, no alterar `projectPath`, `tree.projects`, `Proyecto(s) especificado(s)`, `--project`, evidencias ni agente remoto. Cambios SHALL ser aditivos.

#### Scenario: Agente remoto

- **WHEN** perfil usa workstation remota
- **THEN** se debe definir en qué host se ejecuta health check/start; no se asume app local sin configuración. La comprobación puede marcar `unknown` si no hay visibilidad

#### Scenario: Comando peligroso

- **WHEN** `startCommand` contiene shell injection, rutas fuera de `cwd`, secretos o comandos no permitidos
- **THEN** se rechaza configuración y no se ejecuta

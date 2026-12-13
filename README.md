# RunLab Agrimpex — UI

Frontend del dashboard QA **RunLab Agrimpex** para gestionar perfiles, configurar proyectos de automatización, explorar/ejecutar tests Playwright y consultar resultados/evidencias.

- **Stack:** React 19 + TypeScript + Vite + TanStack Router/Query/Table + shadcn/ui + Tailwind CSS 4.
- **Backend hermano:** `runlab-agrimpex-api` (Express + Socket.io), que expone la API REST, emite eventos en tiempo real y sirve el build en producción.
- **Línea base:** esqueleto UI de `DAM.Frontend.React` (plantilla [shadcn-admin](https://github.com/satnaing/shadcn-admin), MIT © Sat Naing; adaptaciones © potlitel).

## Índice

- [Arquitectura](#arquitectura)
- [Arquitectura distribuida del módulo Docker](#arquitectura-distribuida-del-módulo-docker)
- [Requisitos](#requisitos)
- [Ejecución manual](#ejecución-manual)
- [Ejecución con Docker](#ejecución-con-docker)
- [Ajustes > Stack en producción](#ajustes--stack-en-producción)
- [Ventaja de la imagen Playwright](#ventaja-de-la-imagen-playwright)
- [Por qué el stack pide `chromium-1255`](#por-qué-el-stack-pide-chromium-1255)
- [Anatomía de una corrida: spawn, verificación y resultado](#anatomía-de-una-corrida-spawn-verificación-y-resultado)
- [Caso real: corrida LOG-CUS-001 con el kit `playwright-kit-profesional`](#caso-real-corrida-log-cus-001-con-el-kit-playwright-kit-profesional)
- [Vistas principales](#vistas-principales)
- [Perfiles y avatares](#perfiles-y-avatares)
- [Configuración del proyecto y `playwrightCmd`](#configuración-del-proyecto-y-playwrightcmd)
- [Evidencia gráfica: defaults, nombres y rollback](#evidencia-gráfica-defaults-nombres-y-rollback)
- [Estado del backend y badge de salud](#estado-del-backend-y-badge-de-salud)
- [Vista de salud](#vista-de-salud)

## Arquitectura

```text
runlab-agrimpex-ui (React, dev :5173 / dist en prod)
        │  HTTP /api  +  Socket.io (/socket.io)
        ▼
runlab-agrimpex-api (Express + Socket.io, :3001)
        │
        ├─ Perfiles/workspaces en disco (profiles/<id>/...)
        ├─ Colección y ejecución Playwright sobre projectPath
        └─ Reportes, entornos, Docker, schedules, datos y evidencia
                │
                ▼
      Proyecto de automatización Playwright (AUT / suite)
```

- En desarrollo, Vite hace proxy de `/api` y `/socket.io` hacia `http://localhost:3001`.
- En producción, el backend sirve el `dist` del frontend.
- La sesión de trabajo opera por **perfil activo** (sin autenticación en esta etapa): la UI envía `X-Profile-Id` y se suscribe a la sala Socket.io `profile:<id>`.
- El módulo Docker **no se ejecuta en el servidor central**: se ejecuta en la workstation asignada al perfil, mediante un agente. Ver [Arquitectura distribuida del módulo Docker](#arquitectura-distribuida-del-módulo-docker).

## Arquitectura distribuida del módulo Docker

La UI está centralizada, pero el Docker que inspecciona el panel es **el de la workstation del perfil**, no el del servidor donde corre la API. El socket del daemon nunca sale de la workstation.

```text
Workstation A ── agente (WebSocket saliente + token) ──┐
Workstation B ── agente ───────────────────────────────┼── API central ── Socket.io ── UI
Workstation C ── agente ───────────────────────────────┘
```

El agente ejecuta `check / status / containers / run / stop / start / ensureGrid / collect / runTests / abort` localmente y streams los logs por el mismo canal. La API deja de spawnear `docker` y solo enruta por `agentId/profileId` (también en las calendarizaciones con Docker). El perfil pasa a tener un `workstationId` en vez de un `projectPath` que hoy solo existe en el host donde corre la API. Así la frase queda literal: **UI centralizada, Docker de cada workstation, socket nunca sale de la workstation**.

> [!IMPORTANT]
> ### ¿Quién es el agente?
>
> **No es un servicio web.** No abre puerto, no escucha HTTP, no está en `docker compose` y nadie le habla directamente. Es un **proceso Node de larga duración** — un worker/CLI — que corre en cada workstation con `node agent/index.js`.
>
> Lo que hace es:
>
> 1. Al arrancar, **marca hacia fuera** por Socket.io a `RUNLABQA_AGENT_URL` y se autentica con `agentId` + token.
> 2. Se registra en el `agentRegistry` de la API y se queda esperando `agent:command`.
> 3. Ejecuta la orden **localmente** reutilizando `services/dockerRunner.js` (el mismo código que antes usaba la API) — ahí es donde se spawnea `docker` / `docker compose`.
> 4. Devuelve `agent:result` y va emitiendo `agent:event` con los logs, que la API reenvía a la sala `profile:<id>`.
>
> |                | Agente                                    | API central                        |
> | -------------- | ----------------------------------------- | ---------------------------------- |
> | Rol            | la «mano» en la workstation               | enrutador, registro, persistencia  |
> | Red            | conexión saliente, sin puertos abiertos   | escucha HTTP + Socket.io           |
> | Estado         | stateless, solo `requestId`               | registry + perfiles + reportes     |
> | Arranque       | systemd / NSSM / supervisor               | contenedor del stack               |
>
> Se le dice «servicio» porque conviene registrarlo como servicio del SO para que arranque solo, pero **arquitectónicamente es un cliente, no un servidor**. Eso es justo lo que permite tener workstations detrás de NAT/firewall y sin IP pública: solo la API necesita ser alcanzable. Socket.io reconecta sola ante cortes; el supervisor del SO se encarga si el proceso muere.

> [!NOTE]
> ### Diseño: token global, ID por workstation, `workstationId` por perfil
>
> **El token es global** (uno compartido por la API y todos los agentes): solo responde a la pregunta «¿está autorizado este agente?».
>
> **`RUNLABQA_AGENT_ID` identifica la workstation** (un valor por máquina: `ws-a`, `ws-b`, `ws-c`).
>
> **`workstationId` es por perfil**: es el puntero que dice «este perfil usa esa workstation».
>
> Por eso varios perfiles pueden convivir en la misma UI/API central apuntando a workstations distintas con un único token, y por eso el transporte tiene que acabar siendo una decisión por perfil y no un interruptor global: un perfil con `workstationId` va al agente, y un perfil sin él puede seguir usando su `projectPath` local en el servidor (el caso híbrido previsto).
>
> La consecuencia operativa es que, si algún día cambias una workstation de agente (p. ej. `ws-a` → `ws-a-nuevo`), solo editas ese campo en **Ajustes > Proyecto** de los perfiles afectados; no hay que tocar el token ni redesplegar la API.

### Contrato agente ↔ API

| Elemento | Contrato |
|---|---|
| Registro | Conexión Socket.io **saliente** del agente con `auth: { role: 'agent', agentId, token }`; se une a la sala `agent:<agentId>`. |
| Comando | `agent:command` con `{ requestId, op, profile, args }`, donde `profile` incluye `id` y el `projectPath` de la workstation, y `args` los parámetros (p. ej. `{ action: 'up-build' }`). |
| Progreso | `agent:event` con `{ requestId, event, payload }`; la API lo reemite al room `profile:<id>` como `docker:started`, `docker:log`, `docker:exit` y `profiles:status`. La UI no cambia de eventos. |
| Resultado | `agent:result` con `{ requestId, ok, data, error }`. Resuelve la petición REST que espera respuesta; timeout de 15 s. |
| Operaciones | `check`, `status`, `containers`, `run` (whitelist de acciones de compose), `stop`, `start`, `report` y `ensureGrid` (usado por el scheduler). |
| Agentes conectados | `GET /api/docker/agents` devuelve `{ agents: [{ agentId, label, connectedAt }] }`. |

### Configuración

| Variable / campo | Dónde | Efecto |
|---|---|---|
| `workstationId` | `profiles/<id>/config.json` (Ajustes > Proyecto > ID del agente Docker) | Agente que atiende el perfil. Sin él, `/api/docker/*` responde `400`. |
| `projectPath` | `profiles/<id>/config.json` | Ruta **dentro de la workstation**, usada como `cwd` por el agente. |
| `RUNLABQA_AGENT_TOKEN` | entorno de la API y del agente | Token compartido; sin él la API rechaza conexiones de agentes (fail closed). |
| `RUNLABQA_AGENT_URL` | entorno del agente | URL pública de la API central (`https://…`). |
| `RUNLABQA_AGENT_ID` | entorno del agente | Identificador que debe coincidir con `workstationId`. |
| `RUNLABQA_AGENT_LABEL` | entorno del agente | Etiqueta legible para `/api/docker/agents`. |
| `RUNLABQA_DOCKER_TRANSPORT` | entorno de la API | `agent` (default) o `local` (modo legado: la API ejecuta `docker` en su propio host, solo para desarrollo). |
| `NODE_USE_ENV_PROXY` | entorno del agente | Si está activo, el agente se relanza sin él para que Socket.io no pase por el proxy corporativo; `HTTP_PROXY`/`HTTPS_PROXY` siguen disponibles para Docker. |

En el despliegue centralizado, `VITE_API_URL` y `VITE_SOCKET_URL` son solo el **fallback** horneado; la URL pública efectiva se resuelve en tiempo de ejecución desde Ajustes > Stack, sin reconstruir la UI: ver [Configuración en tiempo de ejecución](#3-configuración-en-tiempo-de-ejecución-sin-reconstruir-la-ui).

### Seguridad

`/var/run/docker.sock` es control total del daemon, que corre como root: quien lo puede usar puede montar `/` y obtener root del host. El agente tiene ese poder **en su propia workstation**, por diseño; la API central no monta ningún socket. Por eso el canal exige token, las acciones de compose están limitadas a una whitelist (`up-selenium`, `up-build`, `rebuild`, `down`, `down-all`) y cada comando queda trazado con su `requestId`. En entorno multiusuario, la autorización *qué usuario puede controlar qué workstation* debe resolverse con la capa de autenticación del dashboard (hoy inexistente).

### Operación y verificación

#### ¿Qué es realmente el agente?

No es un servicio web: **no abre ningún puerto, no escucha HTTP y no forma parte de `docker compose`**. Es un **proceso Node de larga duración** (un worker/CLI) que se instala y ejecuta en cada workstation con `node agent/index.js`. Arquitectónicamente es un **cliente Socket.io saliente** de la API central: al arrancar se conecta a `RUNLABQA_AGENT_URL`, se autentica con `auth: { role: 'agent', agentId, token }`, se registra en `agentRegistry` y se queda a la espera de `agent:command`.

| Aspecto | Agente | API central |
|---|---|---|
| Rol | Ejecutor remoto (la «mano» en la workstation) | Enrutador, registro y persistencia |
| Red | Conexión **saliente**; sin puertos abiertos | Escucha HTTP + Socket.io |
| Estado | Stateless; solo correlaciona `requestId` | Registry en memoria + perfiles/reportes |
| Código | Reutiliza `services/dockerRunner.js` del repo de la API | Orquesta y publica eventos en `profile:<id>` |
| Arranque | Proceso del SO (systemd / NSSM / supervisor) | Contenedor del stack |

Se le suele llamar «servicio» porque conviene registrarlo como servicio del sistema para que arranque automáticamente, pero **no es un servidor**: nadie le habla directamente. Toda la comunicación la inicia él hacia fuera, lo que permite workstations detrás de NAT/firewall y sin IP pública. Si el proceso muere, el supervisor lo relanza; Socket.io ya reconecta sola ante cortes de red.

El daemon Docker (`/var/run/docker.sock`) sigue siendo local a la workstation: el agente es el único que habla con él, con los privilegios del usuario que lo ejecuta (en la práctica, root-equivalente por diseño).

La UI trae una vista didáctica en **`/agent-flow`** («Flujo del agente», enlazada desde `/docker` y el sidebar), con el mismo estilo animado que `/live-flow`: muestra el registro saliente, el comando, la ejecución local de Docker y de Playwright, el streaming de eventos y la persistencia de reportes y artefactos. Es **híbrida**: si `GET /api/docker/agents` responde, resalta los agentes reales y el `workstationId` del perfil; si no, sigue funcionando como simulación.

#### Para ponerlo en marcha

1. Pon `RUNLABQA_AGENT_TOKEN=<token>` en el `.env` de la API y reconstruye el stack.
2. Arranca el agente en cada workstation con `RUNLABQA_AGENT_URL`, `RUNLABQA_AGENT_ID` y el mismo token.
3. Asigna ese ID en **Ajustes > Proyecto > ID del agente Docker** del perfil. El campo tiene un botón **Generar ID** que crea un valor válido (`ws-` + 6 hex); cópialo a `RUNLABQA_AGENT_ID` en la workstation.

```bash
# En cada workstation (repo runlab-agrimpex-api):
RUNLABQA_AGENT_URL=https://dashboard.example.com \
RUNLABQA_AGENT_ID=ws-a \
RUNLABQA_AGENT_TOKEN=<token> \
node agent/index.js

# Desde cualquier navegador con la UI desplegada:
curl -H 'X-Profile-Id: <id>' https://dashboard.example.com/api/docker/agents
```

El panel `/docker` muestra la workstation asignada y si su agente está conectado.

Dos puntos que conviene tener presentes: el agente tiene **root en su workstation** por diseño (el socket no sale de ahí), y las suites se ejecutan **en la workstation asignada al perfil**, no en la API. La API resuelve el entorno y las opciones y se los envía al agente; nunca intenta ejecutar Playwright en el servidor cuando hay `workstationId`.

#### Prerrequisitos de la workstation y contrato de tests

Además del token y el ID, la workstation necesita **el kit de Playwright y sus navegadores instalados** (`npx playwright install`, o `npx playwright install --with-deps` en Linux sin librerías del sistema). `projectPath` del perfil debe ser la ruta **absoluta del kit dentro de esa workstation**; la API no necesita acceso a ese directorio.

El agente atiende tres operaciones nuevas por `agent:command`, todas con el `requestId` de la corrida:

| Operación | Comportamiento |
| --- | --- |
| `collect` | Ejecuta `playwright test --list --reporter=json` con el `projectPath` y comando recibidos. Devuelve `files`, `total` y `projects`. Si falta Playwright, responde con un error explícito. |
| `runTests` | Despacho inmediato. Reutiliza el runner con el contexto enviado por la API y reenvía `execution:*`, `test:*`, `progress` y `test:output` como `agent:event` con el `requestId`. Al terminar emite `agent:result` con el manifiesto de artefactos (JSON del reporte, `report.html`, capturas y traces en base64). |
| `abort` | Cancela la corrida asociada al `requestId` indicado y deja de marcarla como activa. |

La API persiste el manifiesto en `profiles/<id>/reports/agent/<runId>` (extensiones permitidas, sin `..`, 10 MB por archivo y 50 MB por corrida) y los reportes siguen consultables por `/api/reports`. Los valores de entorno se redactan tanto en el agente como en el reenvío de eventos.

Si el agente del `workstationId` no está registrado, `/api/tests/collect` y `/api/tests/run` responden `503` y **no hay fallback a ejecución local**. Si se desconecta a mitad de corrida, se emite `execution:failed`.

#### Transporte híbrido por perfil y rollback

El criterio es **por perfil**, no global:

- Perfil **con** `workstationId` → el agente ejecuta Docker y la suite; el grid se levanta en la misma workstation y la API solo enruta y recibe el reporte y los artefactos.
- Perfil **sin** `workstationId` → se mantiene `projectPath` local y la API ejecuta Docker y Playwright en el servidor (equivalente al modo `local`).

`RUNLABQA_DOCKER_TRANSPORT=local` en el `.env` de la API fuerza el modo legado global para desarrollo y recrea el contenedor; en ese modo el campo `workstationId` se ignora por completo y todas las suites corren en la API. Los artefactos ya transferidos permanecen en el perfil.

#### Diagrama integral: central, workstation, token y Socket.io

El token **no identifica la workstation**: solo autoriza a quien se conecta. El `RUNLABQA_AGENT_ID` identifica la máquina y el `workstationId` del perfil decide a qué máquina se envía cada trabajo. Todo el transporte es una conexión Socket.io **saliente** del agente; nunca se abre un puerto en la workstation.

```mermaid
flowchart LR
  subgraph CENTRAL["☁️ CAPA CENTRAL — stack Docker / API"]
    direction TB
    UI["🖥️ UI React<br/>/tests · /agent-flow<br/>header X-Profile-Id"]
    SOCKET["🔌 Socket.io central<br/>sala profile-id<br/>(eventos en vivo)"]
    REST["🚦 API REST<br/>/api/tests/* · /api/reports<br/>/api/docker/agents"]
    REG["🧭 agentRegistry<br/>agentId → socket"]
    SELECT["🔀 testControl<br/>transporte por perfil"]
    STORE[("🗃️ profiles/id/reports<br/>agent/runId + assets")]
    ENVAPI["🔐 .env central<br/>RUNLABQA_AGENT_TOKEN<br/>RUNLABQA_DOCKER_TRANSPORT=agent<br/>PORT · RUNLABQA_DATA_DIR"]
  end

  subgraph PROFILE["📇 CONFIG DEL PERFIL"]
    CFG["workstationId = ws-a<br/>projectPath = /home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional<br/>playwrightCmd = npx playwright"]
  end

  subgraph LOCALMODE["🧪 MODO LOCAL"]
    LOCALPW["Playwright en la API<br/>sin agente<br/>projectPath montado en el stack"]
  end

  subgraph WS1["🏭 WORKSTATION ws-a —NAT / firewall—"]
    direction TB
    ENVWS["🔑 entorno del agente<br/>RUNLABQA_AGENT_URL=https://dashboard.example.com<br/>RUNLABQA_AGENT_ID=ws-a<br/>RUNLABQA_AGENT_TOKEN=el-mismo-token"]
    AGENT["🤖 node agent/index.js<br/>cliente Socket.io saliente<br/>sin puertos abiertos"]
    DOCKER["🐳 docker.sock local<br/>check · status · run · ensureGrid"]
    PW["🎭 Playwright + navegadores<br/>cwd = projectPath<br/>collect · runTests · abort"]
  end

  WSOTHER["🏭 OTRAS WORKSTATIONS<br/>ws-b, ws-c…<br/>mismo token, ID distinto"]

  UI -->|"HTTP + X-Profile-Id"| REST
  UI <-->|"Socket.io · eventos del perfil"| SOCKET
  REST --> CFG
  CFG --> SELECT
  ENVAPI -.-> REST
  REST --> REG
  AGENT -->|"1) connect: role=agent + agentId + token"| REG
  WSOTHER -->|"connect con su RUNLABQA_AGENT_ID"| REG
  REG -->|"2) agent:command requestId + op + args"| AGENT
  SELECT -->|"3) workstationId con agente online"| AGENT
  SELECT -.->|"sin workstationId o RUNLABQA_DOCKER_TRANSPORT=local"| LOCALPW
  AGENT --> DOCKER
  AGENT --> PW
  PW -->|"4) agent:event: execution:*, test:*, progress, test:output"| SOCKET
  AGENT -->|"5) agent:result: requestId + manifest"| REST
  REST -->|"6) valida rutas/tamaños y persiste artefactos"| STORE
  SOCKET -->|"7) reenvía a la sala del perfil"| UI
  REST -->|"/api/reports/:id y /assets/*"| UI
  ENVWS -.-> AGENT

  classDef central fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e,stroke-width:1px
  classDef station fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:1px
  classDef branch fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:1px
  class UI,SOCKET,REST,REG,SELECT,STORE central
  class ENVWS,AGENT,DOCKER,PW,WSOTHER station
  class CFG,LOCALPW,ENVAPI branch
```

Secuencia de una corrida de tests remota (el mismo `requestId` acompaña cada evento del agente):

```mermaid
sequenceDiagram
  autonumber
  participant UI as UI (sala del perfil)
  participant API as API + testControl
  participant REG as agentRegistry
  participant AG as Agente ws-a
  participant PW as Playwright en ws-a

  UI->>API: POST /api/tests/run (testIds, entorno, opciones)
  API->>REG: agent:command runTests (wait:false)
  REG->>AG: requestId + projectPath + envVars
  AG->>PW: npx playwright test (cwd = projectPath)
  PW-->>AG: progreso: execution:started / test:* / progress
  AG-->>REG: agent:event con requestId
  REG-->>UI: evento reenviado a profile-id
  PW-->>AG: JSON del reporte + capturas
  AG-->>REG: agent:result con reportId, summary y manifest
  REG-->>API: onResult
  API->>API: persiste reports/agent/runId (sin traversal ni archivos de más de 10 MB)
  API-->>UI: /api/reports y /api/reports/:id/assets/*
```

| Variable | Dónde se define | Efecto |
| --- | --- | --- |
| `RUNLABQA_AGENT_TOKEN` | `.env` central **y** entorno de cada agente | Credencial compartida; sin ella la API rechaza la conexión (fail closed). |
| `RUNLABQA_AGENT_ID` | entorno de cada workstation | Identifica la máquina; debe coincidir con el `workstationId` del perfil. |
| `RUNLABQA_AGENT_URL` | entorno de cada workstation | URL de la API a la que conecta el agente (saliente). |
| `RUNLABQA_AGENT_LABEL` | entorno de cada workstation (opcional) | Etiqueta legible en `/api/docker/agents`. |
| `RUNLABQA_DOCKER_TRANSPORT=local` | `.env` central | Interruptor global de rollback: ignora `workstationId` y ejecuta Docker y Playwright en la API. |
| `RUNLABQA_DATA_DIR` | `.env` central | Dónde viven perfiles, colecciones y reportes (montaje persistente). |
| `VITE_API_URL` / `VITE_SOCKET_URL` | `.env` de la UI | Apuntan la UI a la API central; requieren rebuild de la imagen. |

#### Ejemplo: kit de pruebas ubicado en otra workstation

`projectPath` es siempre la ruta **vista por quien ejecuta Playwright**. Si el kit está en `ws-a` en `/home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional`, esa ruta no existe en la API: se guarda literalmente en la configuración del perfil y el agente la usa como `cwd`. No hace falta copiar el kit al servidor ni montarlo en el contenedor; solo viajan el comando, el entorno resuelto, los eventos y el manifiesto de artefactos.

```bash
# 1) En ws-a: preparar el kit y arrancar el agente con el token central.
cd /home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional
npx playwright install
cd /ruta/al/repo/runlab-agrimpex-api
RUNLABQA_AGENT_URL=https://dashboard.example.com \
RUNLABQA_AGENT_ID=ws-a \
RUNLABQA_AGENT_TOKEN=<token> \
node agent/index.js

# 2) En la API: guardar la ruta remota en el perfil (POST reemplaza la config;
#    incluye los campos que ya tenías para no perderlos).
curl -X POST http://localhost:3001/api/config \
  -H 'X-Profile-Id: perfil-1' \
  -H 'Content-Type: application/json' \
  -d '{
    "projectPath": "/home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional",
    "playwrightCmd": "npx playwright",
    "workstationId": "ws-a",
    "envPath": "",
    "txtFolderPath": "",
    "seleniumRemoteUrl": "",
    "errorImagesPath": "",
    "jsonDataPath": ""
  }'

# 3) Verificar registro, recolección y corrida remota desde la API.
curl -H 'X-Profile-Id: perfil-1' http://localhost:3001/api/docker/agents
curl -H 'X-Profile-Id: perfil-1' http://localhost:3001/api/tests/collect
```

Lo equivalente en la UI es **Ajustes > Proyecto**: *ID del agente Docker* = `ws-a` y *Ruta del proyecto* = la ruta absoluta del kit en `ws-a`. Si `ws-a` no está conectada, `/api/tests/collect` y `/api/tests/run` responden `503` con `Agente ws-a no conectado; la corrida no se ejecutará localmente`.

## Requisitos

- Node.js 22.12+ (Vite 7 / `@vitejs/plugin-react-swc`; el Dockerfile usa `node:22-alpine`)
- npm
- API en ejecución (`runlab-agrimpex-api`, por defecto en `:3001`)

## Ejecución manual

Modo recomendado para **desarrollar la UI**: Vite sirve React en `:5173` y proxyiza las llamadas a la API, así que no hace falta configurar URLs ni Docker.

### 1) Requisitos

| Herramienta | Versión | Para qué |
|---|---|---|
| Node.js | **22.12+** (Vite 7 / `@vitejs/plugin-react-swc`) | Dev server y build |
| npm | el que traiga Node | Instalar con `package-lock.json` |
| API | `runlab-agrimpex-api` en `:3001` | REST + Socket.io |

### 2) Instalar y arrancar

```bash
cd runlab-agrimpex-ui
npm ci                 # reproducible: usa package-lock.json
npm run dev            # http://localhost:5173
```

Para exponer el dev server en la red:

```bash
npm run dev -- --host 0.0.0.0
```

En desarrollo **no definas `VITE_API_URL`**: `src/lib/api.ts` usa `/api` relativo y `vite.config.ts` redirige `/api` y `/socket.io` (con `ws: true`) a `http://localhost:3001`. El socket se conecta al mismo origen de la página y hace `profile:join` con el perfil activo.

### 3) Si la API está en otro host/puerto

```bash
cp .env.example .env
# VITE_API_URL=http://10.0.0.50:3001/api
# VITE_SOCKET_URL=http://10.0.0.50:3001   # opcional: se deriva de VITE_API_URL
npm run dev
```

También puedes editar directamente el `target` del proxy en `vite.config.ts`. Con `VITE_API_URL` absoluta las peticiones son cross-origin; la API tiene CORS abierto (uso en red de confianza). Si solo cambias `VITE_SOCKET_URL`, reinicia Vite.

### 4) Verificación y quality gates

```bash
npm run lint
npx tsc -b --noEmit
npm run build
```

`npm run build` genera `dist/` con `tsc -b && vite build`. Para probar ese build con `vite preview`, ten en cuenta que **preview no usa el proxy de dev**, así que hornea la URL absoluta:

```bash
VITE_API_URL=http://localhost:3001/api VITE_SOCKET_URL=http://localhost:3001 npm run build
npm run preview        # http://localhost:4173
```

Comprueba en el navegador que el header muestra el perfil activo y que **Tests** lista specs: eso confirma REST + Socket.io.

### 5) Producción local servida por la API

Si prefieres un solo puerto, construye la UI **sin `VITE_API_URL`** (para que use `/api` relativo) y deja que el backend sirva `dist/`:

```bash
npm run build
cd ../runlab-agrimpex-api
RUNLABQA_DIST_DIR=../runlab-agrimpex-ui/dist npm start
# http://localhost:3001
```

Ver [Ejecución manual de la API](../runlab-agrimpex-api/README.md#ejecución-manual).

---

## Ejecución con Docker

El stack completo (API + UI) se levanta desde **este repo** (`runlab-agrimpex-ui/`), donde ahora vive el `docker-compose.yml`. El build ocurre íntegramente dentro de Docker: no hace falta Node/npm en el host ni copiar `node_modules`.

### 1) Arranque estándar

```bash
cd /home/potlitel/Trabajo/EICMA/Agrimpex/qa-dashboard/runlab-agrimpex-ui
cp .env.example.stack .env  # opcional: los defaults ya funcionan
docker compose up -d --build
docker compose ps
```

| Servicio | Contenedor | URL desde el host | Observaciones |
|---|---|---|---|
| `runlabqa-api` | `runlabqa-api` | <http://localhost:3001> · `/api/docs/` | Healthcheck en `/api/health`; datos en volumen `runlabqa-data` |
| `runlabqa-ui` | `runlabqa-ui` | <http://localhost:3002> | Espera a que la API esté `healthy`; sirve `dist` en `:3000` dentro del contenedor |

> ⚠️ `http://localhost:3000` es el stack DAM de referencia (`dam-frontend`), no este dashboard. Usa **`3002`**. Si necesitas sí o sí el `3000`, detén `dam-frontend` y pon `UI_PORT=3000` en `.env`.

Los perfiles que existían antes de dockerizar se conservan: la API los monta desde `../runlab-agrimpex-api/profiles` en `/data/profiles`, y el kit Playwright se monta en su ruta original. Ver [Conservar los perfiles previos (API)](../runlab-agrimpex-api/README.md#5-conservar-los-perfiles-previos-a-la-dockerización).

La UI se construye con `Dockerfile.npm` (multi-stage, patrón del repo `DeviceActivityMonitor`, rama `feat/docker-onboarding`): `npm ci` + `tsc -b && vite build` en la fase build y `serve -s dist -l tcp://0.0.0.0:3000` en la fase runner. Los otros `Dockerfile*` del repo son experimentales.

### 2) Verificación

```bash
curl -i http://localhost:3001/api/health           # 200 (healthcheck)
curl -i http://localhost:3001/api/health/detail    # 200 o 503 según checks críticos
curl -i http://localhost:3002/                     # 200
docker compose logs -f runlabqa-ui
```

Resultado ya verificado en este equipo:

```text
runlabqa-ui   Up   0.0.0.0:3002->3000/tcp
HTTP 200 /  ·  <title>RunLab Agrimpex — QA Dashboard</title>
Bundle: http://localhost:3001/api y http://localhost:3001
```

### 3) Configuración en tiempo de ejecución (sin reconstruir la UI)

`VITE_API_URL` y `VITE_SOCKET_URL` siguen horneándose en el bundle como **fallback**, pero la UI ya no depende de ellos: en el arranque consulta `/public-config.json` con `cache: 'no-store'` y aplica `apiBaseUrl` / `socketUrl` antes de crear axios y el socket. La API escribe ese archivo desde el `.env` central. Defaults del fallback: `http://localhost:3001/api` y `http://localhost:3001`.

Para desplegar en otro equipo con su hostname real:

1. Define `UPDATE_TOKEN` en el `.env` de este repo y recrea la API para habilitar la administración (sin token, los endpoints devuelven `503` y no revelan ningún valor):

   ```bash
   docker compose up -d --force-recreate runlabqa-api
   ```

2. En **Ajustes > Stack**, teclea ese token y cambia `VITE_API_URL` / `VITE_SOCKET_URL`. El guardado actualiza el `.env` central, publica `public/public-config.json` (con `configVersion`) y crea una copia en `/data/config-backups` (últimas 10).
3. Recarga la UI: usa las URLs servidas en runtime. **No hace falta** `docker compose up -d --build runlabqa-ui` por cambiar el hostname.

Si `/public-config.json` no responde, la UI conserva las URLs del bundle y muestra un aviso de degradación; en ese caso sí puede ser necesario reconstruir o arreglar el montaje.

> Este `.env` de la carpeta del stack **no es** el `.env` del proyecto de pruebas que se edita en Ajustes > Proyecto (`envPath`) ni el de los perfiles. Ajustes > Stack solo toca las variables permitidas del `.env` de Compose; los entornos del kit Playwright siguen gestionándose por perfil.

#### Qué cambios requieren recrear contenedores

Los cambios de URL pública se aplican al recargar. Los de token (`UPDATE_TOKEN`, `RUNLABQA_AGENT_TOKEN`), transporte (`RUNLABQA_DOCKER_TRANSPORT`), puertos y rutas se marcan como **pendiente de aplicar**: la vista muestra el comando exacto, por ejemplo `docker compose up -d --force-recreate runlabqa-api`, que debes ejecutar tú. La aplicación no ejecuta Docker ni muestra valores secretos: estos solo aparecen como «Configurado» y se sobrescriben si tecleas un valor nuevo.

### Ajustes > Stack en producción

Esta sección es un **editor controlado del `.env` central de Compose**, no un login ni un formulario genérico de entorno. En producción abre `https://<host>/settings`, selecciona **Stack** y opera con el mismo cuidado que tendrías editando el `.env` directamente desde el servidor.

#### 1) Concepto y requisitos

- **Token de administración** = `UPDATE_TOKEN` del entorno del API.
- No es usuario, sesión, rol ni `RUNLABQA_AGENT_TOKEN`. Es un **secreto administrativo compartido**: quien lo conoce puede administrar esta sección y las funciones protegidas por el mismo gate.
- `UPDATE_TOKEN` protege `GET/PUT /api/system/stack-config`, `POST /api/system/stack-config/restore`, `POST /api/system/update` y `DELETE /api/system/update-log`. **No protege todos los demás componentes**; producción necesita autenticación/reverse proxy adicional si se requiere.
- Sin `UPDATE_TOKEN`, o con valor vacío, la API responde `503` **fail closed**. Con `x-update-token` incorrecto responde `401`. Con token correcto `200`. La comparación es timing-safe.
- **No se puede activar la sección desde la UI si no existe `UPDATE_TOKEN`.** Hay que escribirlo en el `.env` desde el servidor y recrear `runlabqa-api`.
- El API debe tener permisos de lectura/escritura sobre `/stack-env/.env`, `/stack-env/public/public-config.json` y `/data/config-backups`.
- `/stack-env` y `/data` deben ser persistentes. En este Compose `/stack-env` corresponde a `RUNLABQA_STACK_DIR`, `/data` está en `runlabqa-data`, y los backups van a `/data/config-backups`.
- Producción debe usar **TLS**, origen controlado, CSP contra XSS y reverse proxy con autenticación/rate limiting si el despliegue lo requiere. No exponer esta sección a usuarios no confiables.
- No commitear `.env`, no poner secretos en imágenes, URLs, logs, `docker compose config`, `docker inspect` ni conversaciones. Recomendado `chmod 600 .env`. Un secreto generado para producción debe guardarse en un gestor seguro; no reutilizar tokens de desarrollo.
- Compose aplica prioridad **shell → `.env` → defaults del YAML**. Verificar que no haya overrides de shell como `UPDATE_TOKEN=...` o `VITE_API_URL=...`.
- El `.env` central de **Stack** no es el `.env` del proyecto Playwright (`envPath`) ni los entornos por perfil. Sólo se modifica la allowlist; comentarios y variables no administradas se preservan.

Ejemplo mínimo de producción (valores sensibles no reales):

```dotenv
# .env central; NO versionar. Con el compose actual usa un único valor fuerte.
UPDATE_TOKEN=<token-administrativo-fuerte>
VITE_API_URL=https://qa.example.com/api
VITE_SOCKET_URL=https://qa.example.com
UI_PORT=3002
API_PORT=3001
RUNLABQA_DOCKER_TRANSPORT=agent
RUNLABQA_AGENT_TOKEN=<secreto-separado-para-agentes>
TZ=America/Argentina/Buenos_Aires
```

Con el `docker-compose.yml` actual, `RUNLABQA_STACK_ENV_DIR=/stack-env`, `RUNLABQA_PUBLIC_CONFIG_PATH=/stack-env/public/public-config.json`, `RUNLABQA_DATA_DIR=/data`, `RUNLABQA_STACK_DIR` y `RUNLABQA_PUBLIC_CONFIG_FILE` se configuran a nivel Compose. `RUNLABQA_STACK_ENV_DIR`, `RUNLABQA_PUBLIC_CONFIG_PATH`, `RUNLABQA_STACK_DIR` y `RUNLABQA_PUBLIC_CONFIG_FILE` no son claves editables dentro de Stack. Si se cambia `RUNLABQA_STACK_DIR`, alinear `RUNLABQA_PUBLIC_CONFIG_FILE` con el mismo directorio central. `RUNLABQA_DATA_DIR` aparece en Stack, pero en este Compose el volumen API sigue montado en `/data`; revisar YAML y persistencia antes de cambiarla. No usar `docker compose down -v` en producción.

#### 2) Preparar el gate

1. Definir un `UPDATE_TOKEN` largo y aleatorio en el `.env` del servidor; no duplicar la clave.
2. No commitearlo ni exponerlo en build args. No requiere construir una nueva imagen.
3. Recrear la API; `docker compose restart` conserva el entorno anterior:

   ```bash
   cd /srv/runlabqa
   docker compose up -d --force-recreate runlabqa-api
   docker compose ps
   ```

4. Verificar API sana y configuración pública sin imprimir secretos:

   ```bash
   curl -fsS https://qa.example.com/api/health
   curl -fsS https://qa.example.com/public-config.json
   docker compose logs runlabqa-api
   ```

`VITE_API_URL` y `VITE_SOCKET_URL` siguen siendo **fallback horneado**, pero en runtime la UI lee `/public-config.json` con `cache: 'no-store'` antes de crear axios y Socket.io. Las URLs efectivas deben ser alcanzables desde el navegador, incluido WebSocket; no basta con resolución interna Docker. Si `/public-config.json` falla, se usan los valores del bundle y se muestra aviso de degradación.

#### 3) Flujo completo

1. **Abrir** `https://<host>/settings` → **Stack**.
2. **Autenticar:** pegar `UPDATE_TOKEN` en **Token de administración** y pulsar **Usar token**.
   - `.trim()` elimina espacios extremos.
   - Se guarda en `sessionStorage`, clave `runlabqa-stack-admin-token`, y en memoria React.
   - **`Usar token` no escribe `UPDATE_TOKEN`.** Sólo autentica la pestaña.
   - No usa `localStorage`, cookies ni URL; no es cifrado; XSS puede leerlo. Cerrar la pestaña pierde la credencial; otra pestaña debe reingresarla.
   - Dispara `GET /api/system/stack-config` con header `x-update-token`.
3. **Leer snapshot:** con `200` ver `configVersion`, variables permitidas, `pendingApply` y estado de secretos. `503` indica gate deshabilitado; `401`, token incorrecto; `400`, validación; `404`, restaurar sin backup.
4. **Editar variables normales.**
5. **Actualizar secretos** sólo si corresponde; sin poder leer valores actuales.
6. **Guardar configuración del stack:** `PUT /api/system/stack-config` con `x-update-token`.
7. **Recargar UI** si cambiaron `VITE_API_URL`/`VITE_SOCKET_URL`.
8. **Aplicar `pendingApply` manualmente**, ejecutando comandos mostrados desde el directorio del Compose. La app **no ejecuta Docker**.
9. **Verificar** `docker compose ps`, logs, `/api/health`, `/public-config.json`, `configVersion` y funcionamiento real. `pendingApply` no comprueba que el contenedor ya fue recreado; sólo se recalcula en el siguiente guardado/restauración.
10. Si se cambió `UPDATE_TOKEN`, recrear `runlabqa-api`, limpiar/reingresar el **token nuevo** en el formulario y repetir `GET`. El token anterior deja de servir; la sesión anterior no se invalida automáticamente en el navegador si no se recarga/reautentica.
11. Usar **Restaurar copia anterior** si es necesario, revisar `pendingApply`, recrear lo indicado y reverificar; si restaura `UPDATE_TOKEN`, usar el token restaurado tras recrear la API.

#### 4) Variables editables

**No secretas:**

- `VITE_API_URL`, `VITE_SOCKET_URL`
- `UI_PORT`, `API_PORT`
- `RUNLABQA_DOCKER_TRANSPORT` (`agent`/`local`)
- `RUNLABQA_DATA_DIR`
- `RUNLABQA_PROFILES_DIR`
- `PLAYWRIGHT_KIT_DIR`
- `RUNLABQA_NOVNC_HOST`, `RUNLABQA_NOVNC_PORT`
- `TZ`

**Secretas:**

- `RUNLABQA_AGENT_TOKEN`, separado del `UPDATE_TOKEN`; modificarlo o limpiarlo puede romper conexiones de agentes hasta actualizarlos.
- `UPDATE_TOKEN`, credencial administrativa para Stack y endpoints del sistema protegidos.

`RUNLABQA_AGENT_TOKEN` no sustituye `UPDATE_TOKEN`; `RUNLABQA_DOCKER_TRANSPORT=agent` tampoco implica que el token administrativo sea el token del agente. El snapshot devuelve `null` para secretos y `secrets.KEY.configured`, nunca el valor.

Validación común: texto, máximo **512 caracteres**, sin `\r`/`\n`, clave no permitida rechazada. URLs `http(s)` válidas; puertos `1..65535`; rutas absolutas o relativas a Compose según el caso; hostname válido; `set` secreto no puede estar vacío. Un guardado inválido no aplica parcialmente.

#### 5) Guardar y semántica

`PUT` usa cuerpo real:

```json
{
  "values": {
    "VITE_API_URL": "https://qa.example.com/api",
    "VITE_SOCKET_URL": "https://qa.example.com"
  },
  "secrets": {
    "RUNLABQA_AGENT_TOKEN": { "operation": "keep" },
    "UPDATE_TOKEN": { "operation": "keep" }
  }
}
```

- `keep`: no tocar secreto; defecto.
- `set`: reemplazar con valor no vacío: `{ "operation": "set", "value": "..." }`.
- `clear`: vaciar secreto en `.env`.
- Los secretos no se envían en `values`; las claves no secretas no se envían en `secrets`.
- La UI normalmente envía todas las variables no secretas y `keep` para secretos no modificados.
- Un campo vacío al editar no significa `clear`; conservar requiere `keep`, borrar requiere **Limpiar** + confirmación + Guardar.
- `GET` devuelve `{ values, secrets, pendingApply, configVersion }`; secretos `null`; sólo `configured: true/false`.
- Cada save válido crea backup, `configVersion + 1`, escribe `.env` con temporal + `rename`, regenera `public-config.json`; incluso si no hay cambio real.
- `pendingApply` se recalcula con claves realmente cambiadas y se reemplaza en cada guardado/restauración; no se borra al recrear manualmente.
- El snapshot lee `.env`, pero el proceso usa variables cargadas al iniciar. Recrear contenedor para sincronizar. `.env` editado externamente no regenera público hasta guardar/arrancar API, que regenera en startup.
- Shell→`.env`→defaults sigue aplicando a Compose; no asumir que editar `.env` cambia env de un contenedor ya corriendo.

#### 6) Runtime vs recreación vs rebuild

| Tipo de cambio                                                                                                                                                                                          | Acción                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL`, `VITE_SOCKET_URL`                                                                                                                                                                       | Guardar + recargar UI; no `docker compose build`. `/public-config.json` se regenera.                                    |
| `UPDATE_TOKEN`, `RUNLABQA_AGENT_TOKEN`, `RUNLABQA_DOCKER_TRANSPORT`, `RUNLABQA_DATA_DIR`, `RUNLABQA_PROFILES_DIR`, `PLAYWRIGHT_KIT_DIR`, `RUNLABQA_NOVNC_HOST`, `RUNLABQA_NOVNC_PORT`, `TZ`, `API_PORT` | `docker compose up -d --force-recreate runlabqa-api`.                                                                         |
| `UI_PORT`                                                                                                                                                                                               | `docker compose up -d --force-recreate runlabqa-ui`; cambiar también dirección pública si aplica.                             |
| `API_PORT` + URLs públicas/reverse proxy                                                                                                                                                                | Revisar `VITE_API_URL`, `VITE_SOCKET_URL`, proxy y recrear API + UI según corresponda.                                        |
| `RUNLABQA_STACK_DIR`, `RUNLABQA_PUBLIC_CONFIG_FILE`, `RUNLABQA_STACK_ENV_DIR`, `RUNLABQA_PUBLIC_CONFIG_PATH`, volúmenes                                                                                 | Editar Compose/proxy y recrear; no son variables Stack.                                                                       |
| `RUNLABQA_DATA_DIR`, `RUNLABQA_PROFILES_DIR`, `PLAYWRIGHT_KIT_DIR`                                                                                                                                      | Además verificar volúmenes/rutas; recrear no crea por sí solo almacenamiento persistente.                                     |
| `RUNLABQA_AGENT_TOKEN`                                                                                                                                                                                  | Recrear API **y** actualizar agentes con el mismo secreto; no usar `UPDATE_TOKEN`.                                            |
| `UPDATE_TOKEN`                                                                                                                                                                                          | Recrear API y reingresar token nuevo; no `restart`.                                                                           |
| Cambios de código                                                                                                                                                                                       | `docker compose build runlabqa-api runlabqa-ui` + `docker compose up -d --force-recreate ...`; `restart` no incorpora código. |

`pendingApply` muestra `docker compose up -d --force-recreate runlabqa-api` o `runlabqa-ui`. Con este Compose, `UPDATE_TOKEN`, `RUNLABQA_AGENT_TOKEN`, `RUNLABQA_DOCKER_TRANSPORT`, `RUNLABQA_DATA_DIR`, `RUNLABQA_PROFILES_DIR`, `PLAYWRIGHT_KIT_DIR`, `RUNLABQA_NOVNC_HOST`, `RUNLABQA_NOVNC_PORT`, `TZ`, `API_PORT` requieren recrear API; `UI_PORT`, recrear UI. Como nota anterior, verificar que `RUNLABQA_DATA_DIR` coincida con el mount real; el código calcula pendiente pero no valida tu YAML.

No hay Docker socket automático para Stack. La app no ejecuta `docker compose`; `RUNLABQA_DOCKER_TRANSPORT` es para ejecución Playwright/Docker y no habilita administración.

#### 7) Secretos, `.env`, backups

- Secretos **write-only**: `GET` no revela valor; no hay “mostrar”; `configured` sólo indica no vacío. `public-config` no contiene secretos.
- El token administrativo no se guarda en `.env` al pulsar **Usar token**; sólo **Guardar** tras editar `UPDATE_TOKEN` escribe `UPDATE_TOKEN`.
- `UPDATE_TOKEN` y `RUNLABQA_AGENT_TOKEN` se almacenan en claro en `.env` para poder compararlos; proteger filesystem. No se almacena hash.
- `.env`: preserva comentarios, blancos, orden, quotes y variables no administradas; sólo cambia allowlist; temporal + `rename`; modo `0600`.
- Backups: `/data/config-backups/stack-<timestamp>.env`, máximo **10**; copia completa anterior **incluyendo secretos**; proteger, no exponer, no versionar. `meta.json` contiene `configVersion`/`pendingApply`, no restaurar por separado.
- `public/public-config.json` contiene sólo `apiBaseUrl`, `socketUrl`, `configVersion`; no `UPDATE_TOKEN`.

**Restaurar copia anterior:**

- Botón **Restaurar copia anterior**; confirmación explícita.
- `POST /api/system/stack-config/restore` con `x-update-token`.
- Usa backup `stack-*.env` más reciente; restaura sólo claves permitidas; preserva no administradas.
- Primero crea backup del estado actual; no borra historial; `configVersion + 1`; recalcula `pendingApply`; regenera público.
- `404` si no hay backup; no recrea contenedores; no deshace cambios externos posteriores fuera de la allowlist.
- Si restaura tokens, secretos o puertos/rutas, recrear indicado; si restaura `UPDATE_TOKEN`, usar valor restaurado tras recrear; si restaura URLs, recargar.
- Backup no implica restaurar `configVersion`; no borra backups anteriores.

**Rotación `UPDATE_TOKEN`:** respaldar `.env`/backups → generar valor fuerte → `set` o editar server → Guardar → `docker compose up -d --force-recreate runlabqa-api` → reingresar token nuevo → verificar `200`. Si se limpia `UPDATE_TOKEN`, tras recreate sección `503`; reactivar sólo editando `.env` servidor + recrear. No hay migración de usuarios ni sesiones; revocar = cambiar secreto; limpiar `sessionStorage`/recargar también recomendable.

#### 8) Contrato HTTP actual

| Método | Ruta                               | Auth                                                       |
| ------ | ---------------------------------- | ---------------------------------------------------------- |
| `GET`  | `/api/system/stack-config`         | `x-update-token`                                           |
| `PUT`  | `/api/system/stack-config`         | `x-update-token`                                           |
| `POST` | `/api/system/stack-config/restore` | `x-update-token`                                           |
| `GET`  | `/api/system/public-config`        | No token; sólo `apiBaseUrl`, `socketUrl`, `configVersion`. |
| `GET`  | `/public-config.json` (UI)         | No token; archivo público mínimo.                          |

No añadir `UPDATE_TOKEN` en query params. Usar la UI evita construir estos payloads manualmente. Si se usa curl en producción, cargar secreto sin imprimirlo y no dejarlo en shell history; no ejecutar requests mutativos sin confirmación.

#### 9) Mieles y límites

**Ventajas:** fail closed; sin infraestructura login; timing-safe; header explícito reduce CSRF clásico; no CSRF por cookie; `sessionStorage` efímero no `localStorage`; secretos write-only; allowlist; validación; atomic rename; preservación `.env`; backups + restauración; `configVersion`; runtime sin rebuild URLs; público mínimo; no Docker automático; `UPDATE_TOKEN` separado de `RUNLABQA_AGENT_TOKEN`; rotación simple; scope acotado a claves permitidas.

**Riesgos:** no usuarios/roles; no identidad; no auditoría por actor; no expiración/MFA; no rate limit interno; secreto estático; `.env` clear text; backups contienen secretos; XSS puede robar token; producción necesita TLS + auth perimetral + filesystem; quien tenga token puede cambiar URLs/puertos/rutas/tokens y pedir recreación, aunque no pueda ejecutar Docker; `pendingApply` no confirma ejecución; `.env` vs env cargado; no `down -v`; no restaurar secretos sin recrear y revalidar.

#### 10) Troubleshooting

| Síntoma                                   | Causa probable                               | Acción                                                                      |
| ----------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| `503`, formulario deshabilitado           | `UPDATE_TOKEN` vacío/ausente API             | Definir en `.env`; `docker compose up -d --force-recreate runlabqa-api`.    |
| `401`                                     | token incorrecto/cambiado                    | Reingresar token nuevo; limpiar `sessionStorage`; verificar shell override. |
| `400`                                     | clave no permitida/tipo/longitud/operación  | Corregir; guardado no parcial.                                              |
| `404` restaurar                           | no hay backup                                | Guardar antes; verificar `/data/config-backups`.                            |
| Snapshot no refleja env                   | no recreado / env cargado                    | Recrear API; revisar mount/volumen.                                         |
| URLs no cambian                           | no recargar/public no servido                | Recargar; verificar `/public-config.json`; fallback `VITE_*`.               |
| `pendingApply` persiste                   | no recreado o no recalculado                 | Ejecutar comando; verificar; siguiente guardado recalcula.                  |
| `UPDATE_TOKEN` guardado pero no funciona  | API aún tiene entorno anterior               | `force-recreate`, no `restart`; reingresar token.                           |
| `RUNLABQA_AGENT_TOKEN` no conecta agentes | agentes no actualizados                      | Usar mismo secreto API + agentes; recrear API.                              |
| permisos `.env`/backup                    | usuario contenedor no puede escribir         | Ajustar ownership/mode `0600`; persistencia.                                |
| no se ve secreto                          | write-only                                   | `configured`, no valor; no bug.                                             |

Implementación: `src/features/settings/settings-page.tsx`, `src/features/settings/components/stack-config-section.tsx`, `src/features/settings/use-stack-config-settings.ts`, `runlab-agrimpex-api/routes/stackConfig.js`, `runlab-agrimpex-api/services/stackConfig.js`, `runlab-agrimpex-api/server.js`, `docker-compose.yml`. Documentación extendida: `docs/ONBOARDING_DOCKER.md` (`Ajustes > Stack`, `UPDATE_TOKEN`, `.env` central, `pendingApply`, backups) y [orquestación Docker](<RunLab Agrimpex — Orquestación Docker.md>).

### 4) Ciclo de vida

```bash
docker compose up -d --build          # construir y levantar todo
docker compose up -d --build runlabqa-ui # solo la UI (tras cambiar código)
docker compose logs -f runlabqa-ui
docker compose restart runlabqa-ui
docker compose down                   # conserva runlabqa-data
docker compose down -v                # borra runlabqa-data (no los perfiles del host)
```

### 5) Build y run equivalentes sin Compose

Útil si quieres lanzar solo la UI contra una API que ya está corriendo en `:3001`:

```bash
docker build -f Dockerfile.npm \
  -t runlabqa-agrimpex-ui \
  --build-arg VITE_API_URL=http://localhost:3001/api \
  --build-arg VITE_SOCKET_URL=http://localhost:3001 \
  .

docker run -d --name runlabqa-ui -p 3002:3000 runlabqa-agrimpex-ui
```

> Compose sigue siendo preferible: añade red compartida, `depends_on` con healthcheck y `restart: unless-stopped`.

Ver [guía completa de onboarding Docker](docs/ONBOARDING_DOCKER.md).

> 🧭 **Nuevo en el proyecto?** Empezá por la [guía express de configuración central y runtime](docs/ONBOARDING_DOCKER.md#13-guía-express-para-nuevos-desarrolladores-central-env-editor): incluye un diagrama Mermaid del flujo completo, la receta para cambiar el hostname sin rebuild y los errores típicos (`503`, `401`, banner de degradación, «pendiente de aplicar»).

### 6) Publicar cambios de código: rebuild + recreate

Cuando cambia el código (no solo `.env`), reconstruye las imágenes y fuerza el recreado de los contenedores para que usen los nuevos layers:

```bash
docker compose build runlabqa-api runlabqa-ui
docker compose up -d --force-recreate runlabqa-api runlabqa-ui
docker compose ps
```

`docker compose restart runlabqa-ui` solo reinicia el proceso con la imagen que ya tenía: no incorpora un bundle nuevo ni garantiza que un contenedor existente se vuelva a crear. Tras el recreate, la API debe quedar `healthy` y la UI responder en `http://localhost:3002`.

---

## Docker Compose: referencia detallada

El stack se define en **`docker-compose.yml`**, en este mismo repo, junto con `.env.example.stack` y `docs/ONBOARDING_DOCKER.md`. La referencia completa está en [RunLab Agrimpex — Orquestación Docker](<RunLab Agrimpex — Orquestación Docker.md>); aquí se detalla lo que afecta a la UI.

### Servicio `runlabqa-ui`

| Bloque del YAML | Valor / efecto |
|---|---|
| `build.context` | `.` (este repo). Su `.dockerignore` excluye `node_modules`, `dist`, `.env` local y secretos. |
| `build.dockerfile` | `Dockerfile.npm`: fase `build` con `node:22-alpine`, `npm ci`, `tsc -b && vite build`; fase `runner` con `serve -s dist -l tcp://0.0.0.0:3000`. |
| `build.args.VITE_API_URL` | `${VITE_API_URL:-http://localhost:3001/api}`. Se **hornea en el bundle**. |
| `build.args.VITE_SOCKET_URL` | `${VITE_SOCKET_URL:-http://localhost:3001}`. Origen Socket.io; si se omite, se deriva de `VITE_API_URL`. |
| `build.args.HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` | Proxy para `npm ci` durante el build. |
| `image` | `runlabqa-agrimpex-ui`. |
| `container_name` | `runlabqa-ui`. |
| `restart` | `unless-stopped`. |
| `ports` | `"${UI_PORT:-3002}:3000"`. Contenedor escucha `3000`; host publica `3002` porque `3000` es DAM. |
| `depends_on` | `runlabqa-api` con `condition: service_healthy` → la UI espera a `GET /api/health`. |
| `networks` | `runlabqa-network` (bridge privada con la API). |
| `volumes` | `./public/public-config.json:/app/dist/public-config.json:ro`: el recurso de runtime que escribe la API se sirve desde el mismo origen de la UI. |

### Servicio `runlabqa-api` (configuración central del stack)

| Bloque del YAML | Valor / efecto |
|---|---|
| `volumes` | `${RUNLABQA_STACK_DIR:-.}:/stack-env`: el directorio que contiene el `.env` central. La API solo escribe ahí el `.env` y `public/public-config.json`, con archivo temporal + `rename`. |
| `environment.RUNLABQA_STACK_ENV_DIR` | `/stack-env`, ruta fija que consume el módulo de configuración del stack. |
| `environment.RUNLABQA_PUBLIC_CONFIG_PATH` | `/stack-env/public/public-config.json`, el mismo archivo que monta la UI. |
| `environment.UPDATE_TOKEN` | Habilita Ajustes > Stack y `/api/system/update`. Sin él, `503` (fail closed). |
| `environment.RUNLABQA_DATA_DIR` | `/data`: las copias van a `/data/config-backups`, nunca al repo. |

### Fallback horneado y configuración en runtime

Vite sustituye `import.meta.env.VITE_*` en tiempo de **build**, así que esos valores siguen siendo la base del bundle y deben ser alcanzables desde el navegador. Pero ya no son la única fuente: `src/main.tsx` carga `/public-config.json` **antes de renderizar**, con `cache: 'no-store'`, y aplica `apiBaseUrl` / `socketUrl` a axios y al socket. Si el recurso falla, se usan las `VITE_*` y aparece un aviso.

- Cambiar el hostname desde Ajustes > Stack no exige reconstruir: actualiza el `.env` central y el recurso público con un `configVersion` nuevo.
- `src/lib/socket.ts` deriva el origen del socket de la API cuando no hay `socketUrl` explícita.
- Reconstruir la UI sigue siendo necesario cuando cambia el **código**, no cuando cambian estas URLs.

### Cómo funcionan los `.env` en este YAML

Resumen rápido: Compose lee el **`.env` de este repo** (junto al `docker-compose.yml`) y aplica `${VAR}` / `${VAR:-default}` en el `docker-compose.yml`. La prioridad es: **shell → `.env` → default del YAML**.

```dotenv
# .env (no versionado; plantilla del stack: .env.example.stack)
UI_PORT=3002
API_PORT=3001
VITE_API_URL=http://localhost:3001/api
VITE_SOCKET_URL=http://localhost:3001
```

Distinciones que suelen confundir:

1. **Un solo `.env`, tres lectores.** Compose lo lee para el stack, Vite lo lee en `npm run dev` y el módulo de Ajustes > Stack lo edita (solo la allowlist). En Docker el contenedor no corre Vite: las `VITE_*` quedan como fallback del bundle, pero la URL efectiva se publica en runtime.
2. **Build vs runtime en la UI.** `VITE_*` y los proxies son build-args (`--build`). `UI_PORT` es runtime (`up -d` y ya recrea el contenedor). Las URLs públicas cambiadas desde Ajustes > Stack son runtime puro.
3. **Defaults inline.** `${UI_PORT:-3002}` significa “usa `UI_PORT` si está definida; si no, `3002`”.
4. **Override puntual.** `UI_PORT=3010 docker compose up -d` publica la UI en `3010` sin tocar archivos.
5. **Secretos.** `.env` está ignorado por Git en este repo; nunca subas tokens ni credenciales del AUT.

### Variables clave

| Variable | Default | Fase | Efecto |
|---|---|---|---|
| `UI_PORT` | `3002` | runtime | Puerto publicado de la UI. |
| `API_PORT` | `3001` | runtime | Puerto publicado de la API (a la que apunta el bundle). |
| `VITE_API_URL` | `http://localhost:3001/api` | build / fallback | Base REST del bundle; Ajustes > Stack la reemplaza en runtime. |
| `VITE_SOCKET_URL` | `http://localhost:3001` | build / fallback | Origen Socket.io (override opcional), reemplazable en runtime. |
| `UPDATE_TOKEN` | vacío | runtime | Gate de Ajustes > Stack y `/api/system/update`; sin él, `503`. |
| `RUNLABQA_STACK_DIR` | `.` | runtime | Directorio del `.env` central montado en la API como `/stack-env`. |
| `RUNLABQA_PUBLIC_CONFIG_FILE` | `./public/public-config.json` | runtime | Archivo compartido servido por la UI en `/public-config.json`. |
| `API_BASE_IMAGE` | `node:22-alpine` | build | Base de la API; no afecta al bundle de la UI. |
| `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` | vacíos | build | npm dentro del build. |

Si vienes de los nombres antiguos `qadash-*`, consulta la [migración en la guía de orquestación](<RunLab Agrimpex — Orquestación Docker.md#12-migración-desde-los-antiguos-nombres-qadash->): los servicios, imágenes, contenedores, volumen y red ahora usan el prefijo `runlabqa`.

---

## Ventaja de la imagen Playwright

Esta UI **no usa directamente** `mcr.microsoft.com/playwright:v1.65.2-noble`: la usa la API cuando ejecuta Playwright **dentro de su contenedor**. El dashboard (REST, Socket.io, catálogo, consola en vivo y reportes) funciona igual con la base por defecto `node:22-alpine`.

¿Por qué merece la pena cuando corres tests en Docker?

1. **Catálogo y corridas fiables:** el tag debe coincidir con la versión **efectiva** del kit — la que devuelve `npx playwright --version` (hoy **1.65.2**, que exige la revisión de navegador **`chromium-1255`**). Si las versiones divergen, Playwright no encuentra los binarios y la UI muestra fallos de colección/ejecución (`Executable doesn't exist at ...`). Ver [Por qué el stack pide `chromium-1255`](#por-qué-el-stack-pide-chromium-1255).
2. **Navegadores y librerías del sistema ya instalados:** Chromium, Firefox y WebKit sobre Ubuntu `noble` (glibc). Con `node:22-alpine` (musl) Firefox/WebKit no están soportados y habría que instalar muchas dependencias del sistema.
3. **Menos fragilidad detrás de proxy:** evita repetir `npx playwright install --with-deps` en cada build de la API. La imagen trae además Node y `git`.
4. **Evidencias consistentes:** screenshots, videos y trazas se generan con la misma versión de navegador en local y en CI; la UI puede mostrar la miniatura por reporte y los adjuntos sin sorpresas de entorno.
5. **Mismo contenedor, sin cambios de permisos:** el uid `1000` es `node` en Alpine y `pwuser` en la imagen Playwright, compatible con el volumen `/data`.

**Coste:** es una imagen grande (≈ 1.7 GB) y requiere descargarla una vez. Si solo usas el dashboard o tus tests apuntan a un grid Selenium remoto (`SELENIUM_REMOTE_URL`), quédate con `node:22-alpine`.

Para activarla desde este repo:

```bash
# El tag debe coincidir con: cd playwright-kit-profesional && npx playwright --version
echo 'API_BASE_IMAGE=mcr.microsoft.com/playwright:v1.65.2-noble' >> .env
docker compose up -d --build runlabqa-api
```

El kit de tests ya está montado en su ruta original, así que los perfiles conservan su `projectPath` sin cambios. El detalle completo está en [Ventaja de la imagen Playwright (API)](../runlab-agrimpex-api/README.md#ventaja-de-la-imagen-playwright).

---

## Por qué el stack pide `chromium-1255`

Cuando la variante docker ejecuta una corrida, el reporte puede terminar con:

```text
Error: browserType.launch: Executable doesn't exist at
/home/node/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome
   at ../auth/global-setup.ts:43
```

Ese número **no es arbitrario**: `1255` es la **revisión de navegador** que la versión de Playwright que ejecuta el kit tiene fijada en su `browsers.json`. Esta sección explica de dónde sale, por qué cada variante lo resuelve de forma distinta y qué hacer cuando cambia.

### La cadena de versiones, de arriba abajo

```mermaid
flowchart TD
  PKG["📦 package.json del kit<br/>devDependencies: @playwright/test = ^1.62.1<br/>(el ^ admite actualizaciones 1.6x)"]
  INST["🔗 node_modules/@playwright/test → .pnpm/@playwright+test@1.65.2<br/>instalado el 7-dic — es lo que ejecuta npx playwright"]
  CORE["playwright-core@1.65.2 (dependencia exacta)"]
  BJ["📄 browsers.json<br/>chromium → revision: 1255"]
  LAUNCH["🎬 auth/global-setup.ts:43<br/>chromium.launch({ channel: 'chromium' })"]
  ROOT["🧭 raíz del registry<br/>PLAYWRIGHT_BROWSERS_PATH (no definido) → $HOME/.cache/ms-playwright"]
  EXE["chromium-1255/chrome-linux64/chrome"]
  OK["✅ existe → valida dependencias (ldd) y lanza"]
  ERR["❌ no existe → error fatal:<br/>Executable doesn't exist at ..."]
  OLD["👻 playwright@1.62.1 + playwright-core@1.62.1 huérfanos<br/>revisión 1234 — sobran de la instalación anterior"]

  PKG --> INST --> CORE --> BJ --> LAUNCH --> ROOT --> EXE
  EXE --> OK
  EXE --> ERR
  OLD -.->|"instalación anterior, antes del upgrade del 7-dic"| INST
```

| Pieza | Dónde vive | Versión / valor | ¿La ejecuta `npx playwright`? |
|---|---|---|---|
| Declaración del kit | `playwright-kit-profesional/package.json` | `@playwright/test: ^1.62.1` (el `^` permite subir a 1.65.x) | Es solo una declaración |
| `@playwright/test` instalado | `node_modules/@playwright/test` → `.pnpm/@playwright+test@1.65.2` | **1.65.2** | ✅ Sí — `npx playwright --version` → `Version 1.65.2` |
| `playwright-core` del runtime | `.pnpm/playwright-core@1.65.2` | revisión chromium **1255** | ✅ La que manda |
| `playwright` / `playwright-core` huérfanos | `node_modules/playwright*` (1.62.1) | revisión chromium 1234 | ❌ No — restos de la versión anterior |

> **Mieles:** el `^1.62.1` del `package.json` convive con un instalado 1.65.2 porque el lockfile resolvió hacia arriba en la actualización del 7 de diciembre. Eso significa que **la revisión de navegador que pide el kit puede cambiar sin que nadie toque el `package.json` a mano**: tras un `npm install`/`pnpm install`, vuelve a mirar `npx playwright --version` antes de dar por buena cualquier imagen o caché.

Comprobación en un minuto:

```bash
cd playwright-kit-profesional

# 1) ¿Qué versión corre realmente?
npx --no-install playwright --version
# → Version 1.65.2

# 2) ¿Qué revisión de navegador exige esa versión?
find node_modules -name browsers.json -path '*playwright-core*' \
  -exec grep -H -A1 '"name": "chromium"' {} \; | grep -E 'browsers.json|revision'
# → .../.pnpm/playwright-core@1.65.2/.../browsers.json: "revision": "1255"
# → .../playwright-core/browsers.json: "revision": "1234"   (huérfano, inactivo)

# 3) ¿Qué hay instalado?
ls -la ~/.cache/ms-playwright            # host (convencional)
docker exec runlabqa-api sh -c 'ls -la ~/.cache/ms-playwright'   # contenedor
```

### Cómo decide Playwright qué binario lanzar (y por qué no se puede «redirigir» a otro)

```mermaid
flowchart LR
  RUN["npx playwright test"] --> Q{"¿opción executablePath<br/>en la config?"}
  Q -->|"no: el kit usa channel: 'chromium'"| REG["registry del runtime:<br/>busca SU revisión (1255)"]
  Q -->|"sí"| CUSTOM["usa esa ruta literal<br/>(omite la validación ldd)"]
  REG --> EX{"¿existe<br/>chromium-1255/chrome-linux64/chrome?"}
  EX -->|"sí"| LDD["valida dependencias con ldd<br/>(marcador DEPENDENCIES_VALIDATED)"]
  EX -->|"no"| DIE["executablePathOrDie:<br/>Executable doesn't exist"]
  LDD --> SPAWN["spawn del Chromium<br/>→ login en global-setup"]
```

Las reglas del juego, verificadas contra el código de Playwright:

- La **raíz** del registry es `PLAYWRIGHT_BROWSERS_PATH` si está definida; si no, `$HOME/.cache/ms-playwright`. Esa variable solo cambia la raíz: **la subcarpeta `chromium-1255/chrome-linux64/chrome` la impone la revisión del `browsers.json` del runtime**, no la variable.
- **No existe variable de entorno** que apunte a otro ejecutable de navegador. `executablePath` es una opción de config/launch, y el kit lanza `chromium.launch({ channel: 'chromium' })` en `auth/global-setup.ts` **sin** `executablePath`.
- Si la ruta existe, Playwright valida las dependencias del sistema con `ldd` antes de arrancar (por eso la caché del host contiene el marcador `DEPENDENCIES_VALIDATED`); si falta alguna librería, el error es `Host system is missing dependencies to run browsers`.
- **El navegador se pide en el `global-setup`, antes de que corra un solo test.** El login del kit necesita un `browser` abierto; sin chromium no hay login, sin login no hay sesión y la corrida termina con `exit 1` y un reporte sin tests. Por eso este fallo siempre aparece «demasiado pronto» y con el mismo stack trace.

### Variante convencional: los dos aplicativos publicados fuera de Docker

En la variante convencional, `runlab-agrimpex-ui` (Vite dev en `:5173` o `dist` servido por la API en `:3001`/`:3002`) y `runlab-agrimpex-api` (Express en `:3001`) corren nativos en el host, y **la suite se ejecuta fuera de cualquier contenedor**:

- Perfil **sin** `workstationId` → la API hace `spawn` de `npx playwright` en el propio host.
- Perfil **con** `workstationId` → el agente de la workstation lo ejecuta allí.

En todos los casos el registry es el **del usuario que lanza Playwright** (`~/.cache/ms-playwright`), satisfecho con `npx playwright install` (o `npx playwright install --with-deps`), que descarga **exactamente** la revisión que pide el runtime — hoy `1255`.

En este equipo hay una trampa instructiva: la caché real no contiene un `chromium-1255` descargado, sino una **cadena de symlinks** creada al actualizar el kit:

```mermaid
flowchart LR
  A["chromium-1255<br/>lo que pide playwright 1.65.2<br/>(symlink, 7-dic)"] --> B["chromium-1248<br/>(symlink, 4-nov)"] --> C["chromium-1234<br/>binario real: Chrome for Testing 151.0.7922.34<br/>instalado con la era 1.62.1 (ago)"]
```

Playwright solo comprueba la **existencia de la ruta**, no la revisión del binario que hay detrás: por eso las corridas nativas siguen funcionando con el Chromium viejo. Es un atajo válido mientras la diferencia de versión no rompa el protocolo CDP, pero la instalación «de verdad» sigue siendo `npx playwright install chromium`. Además, el host es Ubuntu (**glibc**): el binario oficial corre y el `ldd` pasa sin sobresaltos.

### Variante dockerizada: por qué falla justo ahí

En el stack compose, el perfil `perfil-1` no tiene `workstationId` (transporte `local`), así que **la API ejecuta Playwright dentro de su propio contenedor** `runlabqa-api`:

- Base por defecto `node:22-alpine`: `HOME=/home/node` y `PLAYWRIGHT_BROWSERS_PATH` sin definir → el registry es `/home/node/.cache/ms-playwright`, que **está vacío**: es el HOME del contenedor, no el del host, y nadie lo monta.
- Por eso el fallo es exactamente `Executable doesn't exist at /home/node/.cache/ms-playwright/chromium-1255/...` en `global-setup.ts:43`, con `exit 1` y sin reporte con tests — el diagnóstico llega al `errorMsg` del reporte y como aviso `execution:warning` en la UI (clasificación de `classifyRunFailure`).
- **Capa 2:** aunque se copiara el chromium del host dentro del contenedor, no serviría: la base es **musl** (Alpine) y los binarios oficiales de Playwright están construidos para **glibc**; además, la ruta del registry pasa la validación `ldd`. La salida limpia no es «copiar el navegador», sino usar una base compatible.

```mermaid
flowchart TB
  subgraph NAT["🎲 Variante convencional — UI y API publicadas en el host"]
    direction TB
    N1["Quién ejecuta la suite: el host, o una workstation vía agente"]
    N2["Registry: ~/.cache/ms-playwright del usuario que lanza Playwright"]
    N3["Satisfacción de 1255: npx playwright install — o la cadena de symlinks de este equipo"]
    N4["SO: Ubuntu glibc → el binario oficial corre y el ldd pasa"]
    N1 --> N2 --> N3 --> N4
  end
  subgraph DOC["🐳 Variante dockerizada — stack compose"]
    direction TB
    D1["Quién ejecuta la suite: el contenedor runlabqa-api (perfil sin workstationId)"]
    D2["Registry: /home/node/.cache/ms-playwright → vacío"]
    D3["Satisfacción de 1255: API_BASE_IMAGE con navegadores de la MISMA versión"]
    D4["SO: node:22-alpine musl → el chromium oficial de Playwright no ejecuta"]
    D1 --> D2 --> D3 --> D4
  end
  FAIL["❌ Executable doesn't exist at<br/>/home/node/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome<br/>en global-setup.ts:43, antes de correr cualquier test"]
  D2 --> FAIL
```

**Vías para satisfacer `chromium-1255` en la variante docker:**

| # | Vía | Cómo | Requisito / límite |
|---|---|---|---|
| 1 | **Imagen con navegadores (recomendada)** | `API_BASE_IMAGE=mcr.microsoft.com/playwright:v1.65.2-noble` en el `.env` del stack + `docker compose up -d --build runlabqa-api` | El **tag debe coincidir con el runtime efectivo** del kit (`npx playwright --version`): `v1.65.2-noble` trae `chromium-1255`. Con `v1.62.1-noble` (los comentarios antiguos del Dockerfile) vendría `chromium-1234` y el error sería **idéntico**. Trae glibc + librerías del sistema. |
| 2 | Instalar la revisión dentro del contenedor | `npx playwright install chromium` con `HOME=/home/node` | Solo sirve con base **glibc**; en `node:22-alpine` el chromium oficial no ejecuta (musl). |
| 3 | Montar la caché del host | montar un volumen en `PLAYWRIGHT_BROWSERS_PATH` hacia `/home/node/.cache/ms-playwright` | Mismo límite musl/glibc + validación `ldd`; los symlinks del host no sustituyen una instalación de la revisión exacta. |

> Este requisito es **ortogonal** a `RUNLABQA_DOCKER_HOST` (ver [runner del API — variante docker](../runlab-agrimpex-api/README.md#4-ejecución-de-tests-runner)): ese resuelve *dónde están los AUT* — reescritura de `API_URL`, ampliación de `no_proxy` y `--host-resolver-rules=MAP localhost <IP del host>` —; `chromium-1255` resuelve *con qué navegador corre el kit*. Los dos hacen falta en la variante docker y ninguno interfiere con el otro. La corrida deja constancia de ambos en su log:

```text
[playwrightRunner] Variante docker: RUNLABQA_DOCKER_HOST=host.docker.internal | --host-resolver-rules=MAP localhost 172.17.0.1 | no_proxy+=host.docker.internal
```

### Recorrido completo de la corrida docker que falla hoy

```mermaid
sequenceDiagram
  autonumber
  participant UI as UI (3002, /tests)
  participant API as API (3001, contenedor)
  participant PW as npx playwright (kit montado)
  participant GS as global-setup.ts
  participant REG as registry /home/node/.cache/ms-playwright

  UI->>API: POST /api/tests/run (proyecto logistic, LOG-CUS-001)
  API->>API: RUNLABQA_DOCKER_HOST → API_URL + no_proxy + wrapper con MAP localhost 172.17.0.1
  API->>PW: spawn: npx playwright test --project=logistic ... --reporter=line,json
  PW->>GS: globalSetup() — login del kit
  GS->>REG: chromium.launch({ channel: 'chromium' })
  REG-->>GS: ❌ chromium-1255/chrome-linux64/chrome no existe
  GS-->>PW: throw → exit 1 (sin reporte con tests)
  PW-->>API: exitCode 1 + stderr
  API->>API: classifyRunFailure → causa + últimas líneas en errorMsg
  API-->>UI: execution:warning + reporte con el diagnóstico
```

### Troubleshooting rápido

| Síntoma | Causa probable | Acción |
|---|---|---|
| `Executable doesn't exist at .../chromium-1255/...` dentro del contenedor | Registry del contenedor vacío (`HOME=/home/node`) | Vía 1 de la tabla anterior (`API_BASE_IMAGE` con el tag que coincida) |
| El mismo error **tras actualizar el kit** | El runtime pide una revisión nueva (p. ej. otra que no sea 1255) | Recalcula: `npx playwright --version` y ajusta `API_BASE_IMAGE` al tag equivalente |
| Funciona en host y falla en Docker | HOME/registry distinto + base musl | Imagen Playwright (glibc) o instalar navegadores sobre base glibc |
| `Host system is missing dependencies to run browsers` | El `ldd` falla en la ruta del registry | Imagen con dependencias incluidas o `npx playwright install --with-deps` en base compatible |
| Corrida nativa «demasiado» rápida con error de Chromium viejo | Atajo por symlinks del host (1255 → 1234) | `npx playwright install chromium` para tener la revisión exacta |
| Quieres ver qué revisión pide tu kit | — | Los tres comandos de [La cadena de versiones](#la-cadena-de-versiones-de-arriba-abajo) |

---

## Anatomía de una corrida: spawn, verificación y resultado

Esta sección documenta el flujo real de ejecución — **igual en las dos variantes** — corrigiendo cuatro ideas habituales sobre cómo funciona la API.

### Ajuste a cuatro ideas habituales

1. **✗ «La API verifica la existencia del paquete `ms-playwright`»** — dos correcciones juntas:
   - `ms-playwright` **no es un paquete npm**: es el **directorio de caché** de navegadores (`~/.cache/ms-playwright`). Los paquetes npm son `playwright`, `playwright-core` y `@playwright/test`.
   - **La API no verifica nada antes del `spawn`.** No hay ni una referencia a `ms-playwright`, `browsers.json` o `chromium` en `services/playwrightRunner.js`. Quien verifica es **Playwright, ya dentro del proceso hijo**, al hacer `chromium.launch` en el `global-setup`: resuelve la ruta en su registry y, si falta, lanza `executablePathOrDie`. La API se entera **a posteriori** (exit code + stderr) y `classifyRunFailure` traduce eso en el mensaje de diagnóstico. O sea: no hay «chequeo previo», hay **detección posterior**.
2. **~ «La versión de chromium requerida por el `package.json`»** — casi: la revisión la fija el `browsers.json` del `playwright-core` **instalado** (1.65.2 → `chromium-1255`), que deriva de la declaración del `package.json` (`^1.62.1` → el lockfile resolvió 1.65.2). Y quien la determina es Playwright al lanzar, no la API.
3. **✓ «Se hace `spawn` y se ejecuta `npx playwright test`»** — correcto, y `spawn` significa literalmente **crear un proceso hijo del sistema operativo** (`child_process.spawn`, `playwrightRunner.js:1100`). La API **no** corre Playwright dentro de su propio proceso: lo delega a un hijo para poder capturar su `stdout`/`stderr`/exit code y poder abortarlo. El perfil aporta el **contexto** (`projectPath`, `playwrightCmd`, variables de entorno, evidencia), pero el `--project=logistic` viene en el **payload** que manda la UI desde la vista Tests (`req.body.project`, validado antes de armar el comando).
4. **~ «El resultado se atribuye a la UI mediante socket.io»** — a medias: es **doble vía** (archivo + eventos en vivo), y el destino de los eventos es la **sala del perfil activo**, no la UI en general.

### Quién verifica qué, y cuándo (puntos 1 y 2)

```mermaid
flowchart TD
  UI2["UI (vista Tests)<br/>POST /api/tests/run<br/>{testIds, project, envFile, params…}"]
  API2["API · routes/tests.js<br/>valida el payload, resuelve el perfil:<br/>projectPath · playwrightCmd · env · evidencia"]
  NOCHK["⚠ NO hay verificación de navegadores aquí<br/>0 referencias a ms-playwright / browsers.json / chromium<br/>en playwrightRunner.js"]
  SPAWN2["child_process.spawn (playwrightRunner.js:1100)<br/>proceso hijo: npx playwright test &lt;targets&gt; --project=logistic …"]
  HIZQ["Convencional: en el host<br/>Agente: en la workstation<br/>Docker: en el contenedor runlabqa-api"]
  PW2["@playwright/test@1.65.2<br/>carga la config del kit (.env.test/.env, wrapper docker si aplica)"]
  GS2["global-setup.ts:43 — login del kit<br/>chromium.launch({ channel: 'chromium' })"]
  BJ["playwright-core@1.65.2 → browsers.json<br/>chromium → revision: 1255<br/>🔍 ¿existe ~/.cache/ms-playwright/chromium-1255/…?"]
  LDD2["✅ ldd (DEPENDENCIES_VALIDATED) → login → tests → reporter json"]
  DIE2["❌ executablePathOrDie → throw → exit 1<br/>⚠ detección POSTERIOR, no previa"]
  APIERR["API recibe exitCode + stderr<br/>classifyRunFailure → causa + últimas líneas"]
  REPO2["profiles/&lt;id&gt;/reports/report_&lt;ts&gt;.json<br/>(error o resultados)"]

  UI2 --> API2
  API2 -.-> NOCHK
  API2 --> SPAWN2
  SPAWN2 --> HIZQ
  HIZQ --> PW2 --> GS2 --> BJ
  BJ --> LDD2
  BJ --> DIE2
  LDD2 --> REPO2
  DIE2 --> APIERR --> REPO2
```

### El flujo completo de una corrida (punto 3 y 4)

```mermaid
flowchart TD
  RUN["POST /api/tests/run {testIds, project, envFile, params…}"]
  PROFILE["Resuelve el perfil:<br/>projectPath · playwrightCmd · env · evidencia"]
  NOWEB["⚠ NO verifica navegadores antes de lanzar"]
  SPAWN3["spawn npx playwright test &lt;targets&gt; --project=logistic …<br/>convencional: host · agente: workstation · docker: contenedor"]
  CONFIG["@playwright/test@1.65.2 → config (.env.test/.env, wrapper docker)"]
  GS3["global-setup → chromium.launch → registry chromium-1255"]
  OK3["✅ login + tests"]
  KO3["❌ exit 1 (sin tests)"]
  PARSER["reporter json → el runner parsea el resultado"]
  DISK["PERSISTENCIA: profiles/&lt;id&gt;/reports/report_&lt;ts&gt;.json<br/>(playwrightRunner.js:1259)"]
  ROOM["EN VIVO: io.to('profile:&lt;id&gt;').emit(<br/>execution:* · test:* · progress · test:output)<br/>(playwrightRunner.js:65)"]
  REST["UI lo lee por REST<br/>/api/reports → historial y detalle"]
  SIO["UI cliente socket.io:<br/>consola y resultados en vivo"]
  WARN["execution:warning si la corrida falló<br/>(classifyRunFailure)"]

  RUN --> PROFILE --> SPAWN3
  PROFILE -.-> NOWEB
  SPAWN3 --> CONFIG --> GS3
  GS3 --> OK3
  GS3 --> KO3
  OK3 --> PARSER
  KO3 --> PARSER
  PARSER --> DISK
  PARSER --> ROOM
  PARSER --> WARN
  DISK --> REST
  ROOM --> SIO
```

- **Persistencia** = archivo JSON en disco → la UI lo consulta por **REST** cuando quieres historial/detalle.
- **Tiempo real** = `io.to('profile:<id>').emit(...)` (línea 65) → la UI se suscribe a esa sala y pinta la consola. **El resultado no viaja guardado en el socket**: el socket solo retransmite eventos; el reporte vive en disco.

### Variante agente: mismos pasos, dos saltos extra

Cuando el perfil tiene `workstationId`, el `spawn` no lo hace la API sino el **agente** en la workstation; para la UI no cambia nada:

```mermaid
sequenceDiagram
  autonumber
  participant UI as UI (socket + REST)
  participant API as API :3001
  participant AG as Agente (workstation)
  participant PW as npx playwright (workstation)

  UI->>API: POST /api/tests/run {testIds, project…}
  API->>AG: agent:command runTests {project, targets, env…}
  AG->>PW: spawn npx playwright test --project=…
  PW-->>AG: stdout/stderr en vivo (reporter line)
  AG-->>API: agent:event {type: 'test:output' | 'progress' | 'execution:end'…}
  API->>API: reemite a la sala profile:&lt;id&gt;
  API-->>UI: execution:* · test:* · progress · test:output
  Note over AG, PW: Al terminar: AG guarda/envía el JSON del reporte
  API-->>UI: execution:warning (si falló) + resultados
```

Así que sí: **los tiros van por ahí** — solo que la «verificación de chromium» no la hace la API (la hace Playwright dentro del hijo, tarde), y el «resultado» se divide entre archivo persistido (REST) y eventos en vivo (socket.io a la sala del perfil).

---

## Caso real: corrida LOG-CUS-001 con el kit `playwright-kit-profesional`

Todo lo descrito hasta aquí aplicado a una corrida **real**, ejecutada el `2026-12-12T00:39:21.183Z` desde la vista Tests contra la variante dockerizada, con los ficheros y líneas de código tal como están hoy en el repo.

### Los datos reales de la corrida

| Dato | Valor real |
|---|---|
| Perfil activo | `perfil-1` — «Perfil 1 - potlitel» (`profiles/index.json`) |
| `projectPath` | `/home/potlitel/Trabajo/EICMA/Agrimpex/playwright-kit-profesional` |
| `playwrightCmd` | `npx playwright` |
| `workstationId` | `""` (vacío) → **transporte local**: el `spawn` lo hace la API |
| Evidencia del perfil | `screenshot: always` · `video: on-first-retry` · `trace: on` · `fullPage: true` |
| Payload enviado por la UI | `project: "logistic"` + `testIds: ["tests/logistic/customs-priorities/customs-priorities-report.spec.ts::Reportes / Aduana — Listar Prioridades Aduana (HU-182) › [LOG-CUS-001] TC1: …"]` |
| Test | `customs-priorities-report.spec.ts:46` → `test("[LOG-CUS-001] TC1: carga el listado unificado con 13 columnas, fechas y Estadía resaltada", …)` |
| Comando montado por `buildArgs` (`playwrightRunner.js:1304-1331`) | `npx playwright test <target> --project=logistic --reporter=line,json` |
| Variante | **docker** — se ve porque el login usa `http://host.docker.internal:8990` (reescritura `RUNLABQA_DOCKER_HOST`) |
| Resultado | `exit 1` antes de ningún test → `report_1797035945994.json`, `summary: {total: 1, errors: 1, duration: 15.185}` |
| Reporte | `profiles/perfil-1/reports/report_1797035945994.json` (+ carpeta hermana `report_1797035945994/assets`) |

### El flujo completo, anotado con datos reales (las dos variantes)

```text
UI (Tests) ──POST /api/tests/run────────────────────────────────────► API :3001
             { testIds: ["tests/logistic/customs-priorities/
                         customs-priorities-report.spec.ts::…
                         [LOG-CUS-001] TC1: carga el listado unificado…"],
               project: "logistic", envFile, params… }
                 │ resuelve el perfil profiles/perfil-1/config.json:
                 │   projectPath   = …/Agrimpex/playwright-kit-profesional
                 │   playwrightCmd = "npx playwright" · workstationId = "" → local
                 │   evidencia     = screenshot always · video on-first-retry · trace on
                 │ ⚠ AQUÍ NO hay verificación de navegadores
                 ▼
       spawn("npx playwright test <targets> --project=logistic --reporter=line,json")
       ← proceso hijo (playwrightRunner.js:1100)
       [convencional: en el host · agente: en la workstation · docker: en el contenedor]
                 ▼
       cwd = projectPath del perfil → @playwright/test@1.65.2
       → carga config (.env.test: 3 vars · .env: 6 vars, incluye RUNLABQA_DOCKER_HOST
         · wrapper docker si aplica)
                 ▼
       global-setup.ts:43 → chromium.launch({ channel: "chromium" })
       → registry …/ms-playwright/chromium-1255/…
                 ├─ ✅ existe → ldd → login (admin@eicmasoft.cu) → tests…
                 └─ ❌ no existe → throw → exit 1   ◄── LO QUE PASÓ EN ESTA CORRIDA
                 ▼
       reporter json → el runner parsea el resultado
                 │
      ┌──────────┴──────────────┐
      ▼                         ▼
 PERSISTENCIA:              EN VIVO:
 profiles/perfil-1/         io.to('profile:perfil-1').emit(
 reports/report_1797035945994.json   execution:* · test:* · progress · test:output)
 (playwrightRunner.js:1259)           (playwrightRunner.js:65)
      │                               │
      ▼                               ▼
 UI lo lee por REST          UI (cliente socket.io): consola y
 GET /api/reports/:id        resultados en vivo de la corrida
 (historial y detalle)
```

La misma cronología, con los pasos reales y sus números de línea:

```mermaid
sequenceDiagram
  autonumber
  participant UI as UI :3002 (vista Tests)
  participant API as API :3001 (contenedor runlabqa-api)
  participant PW as npx playwright (kit montado)
  participant GS as auth/global-setup.ts
  participant REG as /home/node/.cache/ms-playwright

  UI->>API: POST /api/tests/run {testIds: [LOG-CUS-001], project: "logistic"}
  API->>API: perfil-1 → projectPath + npx playwright + evidencia (sin chequear navegadores)
  API-->>UI: execution:started (playwrightRunner.js:1033)
  API->>PW: spawn (línea 1100): npx playwright test target --project=logistic --reporter=line,json
  PW->>PW: inyecta .env.test (3 vars) y .env (6 vars)
  PW->>GS: globalSetup() — login admin@eicmasoft.cu contra host.docker.internal:8990
  GS->>REG: chromium.launch({ channel: "chromium" })
  REG-->>GS: ❌ chromium-1255/chrome-linux64/chrome no existe
  GS-->>PW: throw en global-setup.ts:43 → exit 1 (0 tests ejecutados)
  PW-->>API: exitCode 1 + stderr
  API->>API: classifyRunFailure → errorMsg (código 1, sin tests, causa + últimas líneas)
  API->>API: writeFileSync report_1797035945994.json (línea 1259)
  API-->>UI: execution:warning (línea 1186)
  API-->>UI: execution:completed {reportId, summary: 1 error, 15.185s} (línea 1268)
```

### Qué quedó, de verdad, en disco y en el socket

**En disco** — `profiles/perfil-1/reports/report_1797035945994.json` (extracto real):

```json
{
  "id": "report_1797035945994",
  "timestamp": "2026-12-12T00:39:21.183Z",
  "project": "logistic",
  "summary": { "total": 1, "passed": 0, "failed": 0, "errors": 1, "skipped": 0, "duration": 15.185 },
  "tests": [ { "status": "error", "errorMsg": "Playwright terminó con error (código 1) y el reporte no contiene tests (proyecto \"logistic\", filtro \"…[LOG-CUS-001]…\"). Causa: Error: browserType.launch: Executable doesn't exist at /home/node/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome … at globalSetup (…/auth/global-setup.ts:43:34)" } ],
  "evidenceEnv": { "RUNLAB_SCREENSHOT_FORMAT": "png", "RUNLAB_SCREENSHOT_QUALITY": "90", "RUNLAB_SCREENSHOT_SCALE": "css", "RUNLAB_SCREENSHOT_TIMEOUT": "30000" }
}
```

Ese `errorMsg` es literalmente la salida de `classifyRunFailure`: código de salida + causa raíz (`Executable doesn't exist…`) + últimas líneas del stderr, con el stack trace de `global-setup.ts:43`. Es el «diagnóstico posterior» del punto 1 hecho texto.

**En el socket** — la UI se suscribe a la sala `profile:perfil-1` (el `emit` de la línea 65 la enruta) y recibió, en este orden, los eventos reales que el runner emite:

| Evento | Línea | Qué llevaba en esta corrida |
|---|---|---|
| `execution:started` | 1033 | arranque de la corrida |
| `test:output` | 1062 / 1136 | cada línea de la consola (incluida la marca `Variante docker: RUNLABQA_DOCKER_HOST=…`) |
| `progress` | 1124 | progreso de la corrida |
| `execution:warning` | 1186 | primera línea del diagnóstico de `classifyRunFailure` |
| `execution:completed` | 1268 | `{ reportId: "report_1797035945994", summary: {…} }` |

**Por REST** — la UI después consulta `GET /api/reports/:id` (`routes/reports.js:409`) para pintar el detalle, y `GET /api/reports` (línea 73) para el historial; los adjuntos (screenshots/trazas) se sirven desde `GET /api/reports/:id/assets/*` (línea 374), apuntando a la carpeta hermana `report_1797035945994/assets`.

- **Persistencia** = archivo JSON en disco → la UI la consulta por REST cuando quieres historial/detalle.
- **Tiempo real** = `io.to('profile:<id>').emit(...)` (línea 65) → la UI se suscribe a esa sala y pinta la consola. El resultado no viaja guardado en el socket: el socket solo retransmite eventos; el reporte vive en disco.
- **Variante agente**: mismo esquema, con dos saltos extra — la API manda `agent:command runTests`, el agente hace el *spawn* en la workstation y devuelve los eventos como `agent:event`, que la API reemite a la misma sala `profile:<id>`. Para la UI no cambia nada. (En esta corrida no aplica: `workstationId` estaba vacío.)

> **Mieles del caso:** este reporte es además la prueba de que los dos mecanismos de la variante docker conviven en la misma corrida — el login contra `host.docker.internal:8990` demuestra que `RUNLABQA_DOCKER_HOST` **sí** resolvió dónde están los AUT, y el `Executable doesn't exist at …/chromium-1255/` demuestra que el segundo requisito (el navegador) seguía sin cubrirse. Arreglar uno no arregla el otro.

---

## Vistas principales

- **Dashboard (`/`)**: consola y resultados de la ejecución en vivo del perfil activo.
- **Tests (`/tests`)**: proyecto de pruebas visible/configurado, catálogo de specs, configuración de corrida, consola/resultados y visor de archivos del proyecto.
- **Reportes (`/reports`)**: historial, analítica y detalle de ejecuciones. El historial incluye una **miniatura de evidencia** por reporte (cuando el run genera imagen/`summary.previewImage`) y el detalle permite visualizar adjuntos/evidencias de imagen por test. Si el run adjunta un `.md`, aparece **Ver Reporte (MD)** y **Descargar MD**.
- **Documentación (`/docs`)**: explorador de los archivos Markdown del proyecto (`docs/` por defecto o `docsPath`), con filtro, metadatos y visor seguro con GFM (tablas, listas de tareas, código), copiar y descargar.
- **Evidencia de fallos (`/errors`)**: galería de capturas/evidencias generadas durante corridas.
- **Entornos (`/env`)**: edición de archivos `.env` del proyecto y entornos/variables guardados por perfil.
- **Docker (`/docker`)**: estado del Docker de la **workstation asignada al perfil** (agente conectado, grid, contenedores y diagnóstico) y acciones asociadas. Ver [Arquitectura distribuida del módulo Docker](#arquitectura-distribuida-del-módulo-docker).
- **Calendarización (`/schedules`)**: programación de ejecuciones automáticas.
- **Datos de prueba (`/data`)**: fuentes de datos TXT/JSON (según módulos habilitados).
- **Ajustes (`/settings`)**: configuración de proyecto/rutas, módulos (feature flags), automatización, perfiles y sistema. Incluye la tarjeta **Evidencias de ejecución (Playwright)** para controlar capturas (screenshot/video/trace y página completa) por perfil.
- **Salud (`/health`)**: estado general del backend, uptime, `failedChecks` y listado de checks críticos e informativos con reintento manual.

## Header y herramientas globales

Las páginas principales mantienen herramientas de navegación/utilidad en el header:

- **Búsqueda / Command Menu** (`Ctrl+K` / `⌘K`): acceso rápido a vistas y acciones como cambio de tema.
- **Cambio de tema**: claro, oscuro o sistema.
- **Ajustes visuales (rueda dentada)**: tema, layout, sidebar y dirección.

Además, el sidebar incluye el selector de perfil activo y la navegación por secciones.

## Perfiles y avatares

Cada perfil tiene un avatar **obligatorio** formado por `{ "style": "...", "seed": "..." }`. La UI genera el SVG localmente con DiceBear (`@dicebear/core` + `@dicebear/styles`, versiones fijas); el backend solo persiste `style` y `seed`, nunca la imagen.

- **Estilos disponibles:** `notionists`, `lorelei`, `micah`, `bottts`. La galería modal muestra 24 candidatos, permite cambiar de estilo y generar otros; requiere confirmación explícita.
- **Alta:** tanto "Gestionar perfiles" como Ajustes > Perfiles bloquean "Crear" hasta elegir avatar. Se envía `POST /api/profile-admin` con `{ name, avatar }`.
- **Edición:** el botón de editar abre un diálogo con nombre y avatar; guarda con `PATCH /api/profile-admin/:id` usando `{ name, avatar }`. Si la API falla, el formulario conserva los valores y se puede reintentar.
- **Duplicado:** `POST /api/profile-admin/:id/duplicate` envía solo el nombre; el backend hereda el avatar del origen y la UI muestra el devuelto por la API.
- **Perfiles heredados:** si la respuesta no trae `avatar`, la UI aplica el fallback determinista `{ style: 'notionists', seed: <id> }` en `src/lib/api.ts` y `src/stores/profileStore.ts`. El avatar se muestra en el selector del sidebar, la lista de gestión, Ajustes, el badge del header y `ProfileDropdown`.
- **Persistencia a nivel de fichero:** el backend guarda `avatar: { style, seed }` dentro de cada entrada de `profiles/index.json` (`/data/profiles/index.json` en Docker, montado desde `../runlab-agrimpex-api/profiles`). No hay SVG/PNG ni data URIs en disco, ni peticiones a un servicio de Gravatar. El detalle está en el apartado "Avatar del perfil" del README de `runlab-agrimpex-api`.

### Cómo se obtiene la imagen

- La UI importa los 4 JSON de estilos de DiceBear (`notionists`, `lorelei`, `micah`, `bottts`) embebidos en el bundle.
- `avatarToDataUri()` en `src/lib/profile-avatar.ts` construye en memoria un `data:image/svg+xml…` de 128 px usando `style`, `seed` y un color de fondo derivado del propio `seed`.
- Ese data URI solo vive en el render; nunca se envía ni se guarda. La API valida y persiste únicamente `style` y `seed` (`services/profileManager.js:validateAvatar`, `seed` de 1 a 64 caracteres).

> Este contrato depende del cambio `profile-avatar-persistence` de `runlab-agrimpex-api`: sin él, el alta con avatar es rechazada con `400`.

## Estado del backend y badge de salud

El header muestra una badge informativa del backend junto al cambio de tema. No es una pantalla de carga ni una compuerta: las vistas, las queries y la ejecución siguen disponibles aunque el estado sea `degraded` u `offline`.

### Contrato consumido

| Cliente | Endpoint | Uso |
|---|---|---|
| `systemApi.health()` | `GET /api/health` | Liveness barata usada por Docker; sin `X-Profile-Id` ni filesystem. |
| `systemApi.healthDetail()` | `GET /api/health/detail` | Readiness que alimenta la badge; usa el perfil activo. |

`useHealth` consulta `healthDetail()` con React Query bajo la key `['health', 'detail']`, con `refetchInterval` de **30 s**, `staleTime` de 10 s y `retry: 1`. El intervalo es el mismo que el del healthcheck del contenedor para que la badge refleje el estado real sin sondeos costosos. Un error de red se convierte en `offline`: nunca se lanza a los componentes ni bloquea otras queries.

### Estados

`HealthStatus` en `src/types/contract.ts` define los estados devueltos por la API; `HealthBadgeStatus` añade `offline` para el caso en que la UI no pueda contactar al backend.

| Estado API | Código HTTP | Etiqueta de la badge | Significado |
|---|---|---|---|
| `ok` | `200` | `OK` | Checks críticos e informativos sin fallos. |
| `degraded` | `200` | `Degradado` | Falló al menos un check informativo; se listan sus ids en `failedChecks`. |
| `unhealthy` | `503` | `Sin conexión` | Falló un check crítico (perfiles, reportes o galería configurada). |
| `offline` | — | `Sin conexión` | La UI no obtuvo respuesta de `/api/health/detail`; no forma parte de `HealthStatus`. |

`failedChecks` contiene identificadores estables (`profiles`, `reports`, `evidenceGallery`, `profile`, `projectPath`, `playwrightKit`, `scheduler`, `socket`, `dockerGrid`). El estado `not_configured` no cuenta como fallo. La respuesta de salud no incluye rutas, tokens ni valores de entorno; por eso la badge solo muestra los ids y un mensaje genérico.

Cuando el estado no es `ok`, aparece el botón de reintento: llama a `refresh()` y vuelve a consultar `/api/health/detail` sin recargar la página ni reiniciar otras vistas.

### Vista de salud

La ruta `/health` (visible en **Sistema > Salud**) reutiliza `useHealth` para mostrar el mismo estado del header con detalle: estado general, tiempo activo, `failedChecks` y dos listados con los checks **críticos** e **informativos**, sus mensajes genéricos y su estado (`OK`, `Degradado`, `Crítico`, `Sin configurar`). El botón **Actualizar** dispara el mismo `refresh()` que la badge, sin recargar la página.

La vista incorpora varias ayudas visuales, todas derivadas de la respuesta ya consultada:

- **Iconos y badges semánticos**: cada check lleva un icono Lucide propio (perfiles, reportes, galería, ruta, Docker, etc.) y un badge verde para `OK`, ámbar para `Sin configurar` y rojo para fallos. El color siempre se acompaña de su etiqueta textual.
- **Tendencia y salud agregada**: un sparkline de área muestra el historial del tiempo activo de las últimas respuestas y un indicador radial el porcentaje de checks correctos. El historial vive en memoria; al recargar se muestra «Sin datos» hasta acumular dos muestras. No hay endpoint nuevo ni llamadas API adicionales.
- **Frescura del sondeo**: una cuenta regresiva indica cuándo llega el próximo sondeo (30 s) y un punto parpadeante aparece solo mientras la consulta está en curso. Ambos se derivan de `dataUpdatedAt` e `isFetching` de la misma query; no existe un segundo intervalo.
- **Detalle por check**: cada fila muestra el tiempo relativo desde la última verificación («Hace 5 s») y un panel expandible **Ver detalle** con el mensaje sanitizado. La vista nunca muestra stack traces, rutas del sistema de archivos, tokens ni valores de entorno.
- **Acción rápida**: los checks `not_configured` incluyen un enlace **Configurar ahora** que abre **Ajustes** (`/settings`) sin abandonar la sesión del perfil activo.

En caso de desconexión se muestra un aviso, pero las vistas y las queries siguen funcionando: la página es informativa y no introduce ninguna compuerta. El aviso, los gráficos vacíos y la cuenta regresiva conviven con la estructura de la página. El intervalo de sondeo sigue siendo el mismo que el de la badge (30 s).

### Rollback

Para retirar solo el indicador, elimina el import y el elemento `<HealthStatusBadge />` de `src/components/layout/header-tools.tsx`. Opcionalmente se pueden borrar `src/components/health-status-badge.tsx`, `src/hooks/use-health.ts`, sus tests y los tipos/métodos `Health*` y `systemApi.health*`. Los endpoints del API y el `HEALTHCHECK` de Docker son independientes: pueden permanecer activos sin afectar a perfiles, reportes ni assets. No hay migración de datos.

Verificación puntual tras el cambio:

```bash
npx tsc -b --pretty false
npx vitest run src/lib/api.health.test.ts src/hooks/use-health.test.tsx src/components/health-status-badge.test.tsx
```

## Actualizaciones del sistema y bitácora

La sección **Ajustes > Sistema** muestra el estado de los repositorios del dashboard y permite ejecutar una actualización remota. La UI consume `GET /api/system/updates` (solo lectura, sin token) para listar cada repo con rama, `head`, commits pendientes (`behind`/`ahead`), cambios locales y errores. El volcado JSON completo queda dentro de un `<details>` «Ver datos crudos», por lo que la vista principal es legible aunque la API agregue campos nuevos.

- **Ejecutar actualización**: `POST /api/system/update` con la cabecera `x-update-token`. El token se ingresa en la tarjeta y **nunca se persiste**; se conserva si la API rechaza (`401`/`503`) y se limpia tras una respuesta exitosa. El resultado (`success`, `error`, `disabled`, `results`) se toma de la **respuesta HTTP**, no del socket, de modo que se ve aunque no lleguen eventos.
- **Estado de habilitación**: la UI distingue `Consultando…`, `habilitada` y `deshabilitada`. Si `GET /system/updates` falla, se muestra el error y el último estado conocido sin deshabilitar el formulario: todavía se puede intentar actualizar.
- **Refresco**: el botón «Actualizar» usa `isFetching` (gira y se deshabilita durante la consulta), separado de la carga inicial.

### Persistencia de los eventos

La bitácora ya no vive en el navegador. La API anexa cada evento `system:update` a `<RUNLABQA_DATA_DIR>/logs/system-update.jsonl` (`services/systemUpdateLog.js`) antes de emitirlo por socket. Cada entrada incluye un `id` estable (`crypto.randomUUID()` si la API no lo provee), `at`, `message` y `type`; los mensajes se truncan a 4000 caracteres y el archivo conserva como máximo **500 eventos** (rotación con temporal + `rename`). Las líneas corruptas se ignoran al leer.

| Endpoint | Token | Uso en la UI |
|---|---|---|
| `GET /api/system/update-log?limit=200` | No | Carga el historial persistido al abrir Ajustes. `limit` se acota a 1–500. |
| `DELETE /api/system/update-log` | Sí (`x-update-token`) | Limpia la bitácora. El botón «Limpiar» se deshabilita sin token y muestra el progreso mientras limpia. |

La UI fusiona el historial persistido con los eventos que llegan por socket (`mergeSystemLogs`), deduplica por `id` y ordena por fecha. Si la API no expone `/system/update-log` (versión anterior, error de red o `404`), la vista avisa «Historial no disponible», sigue mostrando los eventos en vivo y mantiene habilitada la ejecución de actualizaciones; la limpieza queda deshabilitada porque no hay bitácora persistida que borrar.

> `UPDATE_TOKEN` protege `POST /api/system/update` y `DELETE /api/system/update-log`. Sin él, ambos responden `503`; con un value incorrecto, `401`. En Docker se define en el `.env` del stack y se monta como variable de runtime.

## Tests: proyecto visible y visor de archivos

En la vista `/tests`:

- Se muestra de forma destacada el **proyecto de pruebas configurado** para el perfil activo (ruta `projectPath`, comando Playwright, projects y cantidad de tests del catálogo), con estado **Configurado / Sin configurar**.
- El **catálogo** permite recolectar/actualizar specs, buscar, seleccionar tests/archivos y lanzar corridas con parámetros (project, grep, workers, fuente de variables, Docker, `params`).
- El botón **Abrir archivo** (y la acción «Ver» por archivo del catálogo) abre un **visor de contenidos** para cualquier archivo del proyecto:
  - Apertura por ruta relativa al `projectPath` configurado (p. ej. `playwright.config.ts`, `tests/...`).
  - Metadatos (ruta, tamaño, fecha de modificación, líneas), búsqueda dentro del archivo, ajuste de línea, copiado de ruta/contenido y numeración de líneas.
  - El contenido se obtiene vía `GET /api/tests/file?name=<ruta-relativa>` (lectura dentro del proyecto).

> Si al ejecutar aparece «Project path not configured», configura el proyecto en **Ajustes > Proyecto** (ruta del proyecto y comando Playwright) y actualiza el catálogo.

## Documentación Markdown y reportes MD

La vista **Documentación (`/docs`)** lista recursivamente los archivos `.md` (`.MD` incluido) de la carpeta configurada y los abre en un visor reutilizable (`src/features/docs/markdown-viewer.tsx`):

- **Render seguro:** `react-markdown` + `remark-gfm`, sin `dangerouslySetInnerHTML` ni HTML crudo; enlaces/imágenes limitados a `http`, `https`, `mailto` y rutas relativas.
- **Formato:** encabezados, párrafos, listas, listas de tareas, tablas GFM, blockquotes, código inline/fenced, tachado y separadores con estilo `prose` (claro/oscuro) y scroll horizontal en tablas/código.
- **Diagramas Mermaid:** los bloques ` ```mermaid ` se renderizan como gráfico SVG con el tema claro/oscuro de la app; la librería se carga de forma diferida (`import()` dinámico, sólo si el documento tiene bloques Mermaid) y, si la definición falla, se muestra el código fuente como *fallback*.
- **Imágenes relativas:** `![alt](ruta)` se resuelve contra la carpeta del `.md` abierto. En `/docs` y en el README del proyecto vía `GET /api/tests/assets/<ruta-relativa-al-projectPath>` (sólo imágenes `.png/.jpg/.jpeg/.gif/.webp/.avif/.svg`, con contención por `realpath` dentro del `projectPath` del perfil) y en los reportes vía `GET /api/reports/:id/assets/*`; las URL externas o ya absolutas se usan tal cual. Las imágenes cargan con `loading="lazy"`.
- **Acciones:** copiar contenido raw, copiar ruta, descargar `.md`, recargar y reintentar; metadatos de nombre, ruta relativa, tamaño y fecha.
- **Descubrimiento:** `docsPath` vacío usa `<projectPath>/docs`; la API sólo lee dentro de `projectPath` (contención por `realpath`, rechazo de traversal/symlinks/NUL) y limita tamaño y cantidad de archivos.

Los **reportes de pruebas** pueden adjuntar un `.md` por corrida cuando `testReportEnabled` está activo. La API copia el archivo generado a los assets del run (`markdown/<nombre>.md`, sin sobrescribir) y propaga `markdownReport` más los alias `markdownReportPath`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource`, `markdownReportStatus`, `markdownReportError` y `summary.markdownReport*`. El fallo al localizar/copiar el reporte **no bloquea** la ejecución. En el historial y el detalle, **Ver Reporte (MD)** abre el visor y **Descargar MD** baja el archivo respetando el perfil activo (`X-Profile-Id`).

La configuración se guarda en `profiles/<id>/config.json`; los campos nuevos son opcionales y los reportes antiguos siguen funcionando sin migración. Rollback: retirar `docsPath`, `testReportEnabled` y `testReportPath` de la configuración y eliminar `src/features/docs/` más las acciones MD de reportes.

## Configuración del proyecto y `playwrightCmd`

La configuración por perfil se gestiona en **Ajustes > Proyecto** (persistida por la API en `profiles/<id>/config.json`).

Campos principales:

- **Ruta del proyecto (`projectPath`)**: ruta absoluta al proyecto de automatización Playwright.
- **Archivo .env (`envPath`)**: archivo de entorno del proyecto (opcional; también puede detectarse).
- **Comando Playwright (`playwrightCmd`)**: **comando base** que la API usa para recolectar y ejecutar tests.
  - **Valor recomendado:** `npx playwright`
  - **Importante:** es el comando base, **sin** subcomando `test`; el backend agrega `test` y los argumentos necesarios:
    - Colección: `<playwrightCmd> test --list --reporter=json`
    - Ejecución: `<playwrightCmd> test <targets> [--project=...] [-g ...] [--workers=...] --reporter=line,json`
  - Ejemplos válidos: `npx playwright`, `pnpm exec playwright` (según el entorno del proyecto).
  - Si usas `npx playwright test` como base, el comando resultante será incorrecto (duplicará `test`).
- **Comando Pytest (`pytestCmd`)**: campo **deprecado** mantenido por compatibilidad; para proyectos Playwright usa `playwrightCmd`.
- Rutas opcionales de datos/evidencias y URL remota de Selenium/Grid según los módulos habilitados.
- **Ruta de documentación (`docsPath`)**: carpeta cuyos `.md` se listan recursivamente en `/docs`. Vacío usa `<projectPath>/docs`; admite ruta relativa o absoluta **dentro** de `projectPath`. El botón **Escanear** valida y cuenta documentos sin guardar la configuración ni crear carpetas.
- **Reportes de pruebas en Markdown (`testReportEnabled`, `testReportPath`)**: al activarlo, cada corrida busca el `.md` generado por la suite y lo adjunta al reporte para habilitar **Ver Reporte (MD)**. `testReportPath` admite archivo `.md`, carpeta o glob (`reports/**/*.md`); vacío usa patrones convencionales (`report.md`, `test-report.md`, `test-report-*.md`, `reports/**/*.md`, `test-results/**/*.md`, `playwright-report/**/*.md`).
- **Evidencias de ejecución (Playwright) (`evidence`)**: permite definir overrides por perfil para `screenshot` (`always`/`only-on-failure`/`off`), `video`, `trace` y `fullPage`, además de `imageFormat`, `imageQuality` y `scale`. La opción *“Según proyecto (sin override)”* respeta el `playwright.config` del proyecto. Con `screenshot = always` se generan capturas también para tests pasados y el historial puede mostrar una foto por reporte.

### Evidencia gráfica: defaults, nombres y rollback

| Concepto | Contrato |
|----------|----------|
| Defaults | `EVIDENCE_DEFAULTS` en `src/types/contract.ts`: `imageFormat: 'png'`, `imageQuality: 90`, `scale: 'css'` y `screenshotTimeout: 30000` ms (este último sin campo en la UI). Un perfil sin esos campos usa los defaults; la calidad solo se aplica a JPEG. |
| Nombres | El helper del kit produce `screenshot-<paso>` y registra `expected-screenshot`. La UI extrae el paso desde `captureName` (`stepFromCaptureName`) y distingue `capture` de `failure-artifact`; no renombra los archivos. |
| Acceso | `assetPath` se sirve por `/api/reports/:id/assets/*` (segmentos codificados en `reportsApi.assetUrl`). La galería también lee el manifiesto `.runlab-evidence.json` de la carpeta de evidencias. |
| Visualización | Miniaturas y visor con `object-contain`, zoom y descarga del original; el PDF calcula el recuadro con dimensiones reales, convierte WebP a PNG y solo muestra placeholder si el asset no existe. |
| Rollback | Revertir este repo: `src/types/contract.ts`, `src/lib/api.ts`, `src/lib/evidence.ts`, panel de ajustes, galería/visor, detalle de reporte, `report-pdf.ts` y sus tests. Los campos nuevos de la API son opcionales: con la UI anterior los reportes nuevos se leen como evidencia clásica y con la UI actual se leen reportes antiguos. No hay migración de datos. |

Los mismos defaults y contrato de nombres se documentan en
`../../playwright-kit-profesional/README.md` y
`../runlab-agrimpex-api/README.md`; los tres repos se despliegan y revierten de
forma independiente.

## Estructura relevante del frontend

```text
src/
  components/        # UI base, layout, header, theme/config/search
  context/           # theme, layout, search, direction, font
  features/
    execution/       # dashboard, tests, catálogo, corrida, consola, visor de archivos
    reports/         # historial y analítica, reportes Markdown
    docs/            # documentación Markdown y visor seguro
    errors/          # evidencia de fallos
    environment/     # archivos .env y entornos guardados
    docker/          # control/estado Docker
    health/          # vista de salud del backend
    schedules/       # calendarización
    test-data/       # datos TXT/JSON
    settings/        # configuración, módulos, automatización, perfiles, sistema
    profile-session/ # sesión/perfil activo
  lib/api.ts         # cliente API y contratos de endpoints
  routes/            # rutas TanStack Router
  stores/            # estado global (perfil, etc.)
  types/contract.ts  # tipos del contrato con la API
```

## Notas

- Los módulos disponibles pueden variar según los **feature flags** del perfil activo.
- Las capacidades Docker dependen del perfil y de que su **agente de workstation** esté conectado; las rutas locales (`projectPath`) se resuelven en la workstation, no en el servidor. Ver [Arquitectura distribuida del módulo Docker](#arquitectura-distribuida-del-módulo-docker).

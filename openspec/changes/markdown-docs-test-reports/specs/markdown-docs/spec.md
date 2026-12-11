# Spec Delta

## Purpose

Permite descubrir, inspeccionar y leer documentación Markdown por perfil con renderizado accesible, metadatos, rutas seguras y convenciones de carpeta sin alterar los perfiles existentes.

## ADDED Requirements

### Requirement: Renderizado Markdown seguro y accesible

El visor SHALL renderizar contenido `.md` sin permitir ejecución de HTML, scripts ni URLs inseguras; MUST conservar títulos, párrafos, listas, listas de tareas, blockquotes, tablas, enlaces, bloques de código con lenguaje e inline code; MUST ofrecer scroll horizontal para tablas y código; MUST mantener contraste, navegación por teclado, semántica accesible y estilos claro/oscuro.

#### Scenario: Renderizar un documento Markdown completo

- **WHEN** el usuario abre un `.md` con títulos, listas, blockquote, tabla y código
- **THEN** el contenido aparece renderizado con jerarquía tipográfica, tablas legibles y bloques de código; no se ejecuta contenido embebido

#### Scenario: Bloquear HTML o URLs peligrosas

- **WHEN** el Markdown contiene scripts, HTML arbitrario, eventos inline, `javascript:` URLs u otras URLs inseguras
- **THEN** el contenido inseguro no se ejecuta ni inserta como HTML activo; el resto del documento sigue legible

#### Scenario: Renderizar contenido malformado

- **WHEN** el Markdown tiene sintaxis incompleta o tablas imperfectas
- **THEN** el visor muestra el contenido disponible sin fallar ni bloquear otras secciones

### Requirement: Metadatos y acciones del documento

El visor SHALL mostrar nombre, ruta relativa, tamaño en bytes, fecha de modificación y origen; MUST permitir copiar contenido Markdown crudo, copiar ruta, descargar el archivo `.md`, recargar, cerrar y recuperarse de errores de portapapeles o descarga.

#### Scenario: Consultar metadatos de un documento

- **WHEN** se abre un documento con tamaño y fecha conocidos
- **THEN** el visor muestra nombre, ruta relativa, tamaño, fecha de modificación y si la raíz es `configured` o `autodetected`; los valores ausentes aparecen como `—`, no como inventados

#### Scenario: Copiar o descargar el documento

- **WHEN** el usuario elige copiar contenido, copiar ruta o descargar
- **THEN** la acción usa el contenido o nombre original del `.md`, muestra confirmación o error accionable y conserva el contenido sin alterar el archivo original

#### Scenario: Recargar un documento cambiado

- **WHEN** el usuario recarga un documento que cambió en disco
- **THEN** el visor solicita nuevamente contenido y metadatos sin reutilizar silenciosamente una versión obsoleta

### Requirement: Descubrimiento recursivo de archivos Markdown

El sistema SHALL listar todos los archivos `.md` regulares bajo la raíz de documentación incluyendo subcarpetas, con extensión insensible a mayúsculas, ruta relativa POSIX, nombre, tamaño y mtime; MUST ordenar por ruta relativa y excluir symlinks que salgan de la raíz, symlinks inseguros y archivos no regulares.

#### Scenario: Listar documentación en subcarpetas

- **WHEN** la raíz contiene `README.md`, `guia/uso.md`, `guia/detalle/API.MD` y archivos no Markdown
- **THEN** se listan los tres `.md` con rutas relativas incluyendo `guia/`, sin incluir archivos `.txt`, `.html`, carpetas ni `.md` fuera de la raíz

#### Scenario: Documentación vacía

- **WHEN** la raíz existe y no contiene `.md`
- **THEN** la ruta `/docs` muestra un estado vacío accionable; no crea ejemplos ni falla

#### Scenario: Symlink externo

- **WHEN** una subcarpeta o archivo `.md` es symlink que apunta fuera de la raíz permitida
- **THEN** no se lista ni se lee; el escaneo reporta una exclusión segura o simplemente omite ese symlink sin exponer el destino

### Requirement: Convención docsPath opcional por perfil

El sistema SHALL leer `docsPath` opcional en `profiles/<id>/config.json`; si está vacío o ausente MUST autodetectar `<projectPath>/docs`; rutas relativas se resuelven contra `projectPath`; rutas absolutas se aceptan sólo si su `realpath` está contenido en `projectPath`; MUST rechazar `..`, NUL, traversal, raíces fuera del proyecto y escapes por symlink sin borrar otros campos del perfil.

#### Scenario: Usar docs/ por defecto

- **WHEN** un perfil existente no define `docsPath` y `<projectPath>/docs` existe
- **THEN** la documentación se lista desde `<projectPath>/docs`, `source` es `autodetected`, y el perfil sigue funcionando sin migración

#### Scenario: Usar docsPath relativa

- **WHEN** `docsPath` es `documentacion/manuales` y existe `<projectPath>/documentacion/manuales`
- **THEN** la raíz efectiva es `<projectPath>/documentacion/manuales`, `source` es `configured`

#### Scenario: Rechazar raíz fuera del proyecto

- **WHEN** `docsPath` es `../docs`, una ruta absoluta externa o un symlink que resuelve fuera de `projectPath`
- **THEN** se rechaza con error accionable y no se listan ni leen archivos fuera de la raíz permitida

#### Scenario: Falta projectPath

- **WHEN** el perfil activo no tiene `projectPath` o la carpeta del proyecto no existe
- **THEN** se devuelve `project-not-configured` o `project-missing`, no se infiere documentación desde el directorio de la API

### Requirement: Protección de rutas de contenido

El endpoint de contenido SHALL aceptar sólo nombres/rutas relativas a la raíz para archivos `.md` regulares; MUST rechazar rutas absolutas, `..`, NUL, traversal, separadores inseguros, extensiones no `.md`, symlinks externos y acceso fuera de la raíz; MUST verificar `realpath` y containment con límite de separador; MUST no revelar contenido ni rutas reales fuera de la raíz.

#### Scenario: Leer una ruta relativa válida

- **WHEN** se solicita `guia/uso.md` o `guia/uso.MD` existente dentro de la raíz
- **THEN** se devuelve contenido UTF-8, metadata y ruta relativa normalizada sin exponer `projectPath` real si no es necesario

#### Scenario: Intentar traversal

- **WHEN** se solicita `../secreto.md`, `guia/../../secreto.md`, una ruta absoluta, `%2e%2e%2fsecreto.md` decodificado, NUL o `secreto.txt`
- **THEN** se responde con error `invalid-path`, `not-markdown`, `file-outside-root` o `file-not-found` según corresponda; no se lee ningún byte fuera de la raíz

#### Scenario: Symlink a archivo interno o externo

- **WHEN** un `.md` es symlink que apunta dentro o fuera de la raíz
- **THEN** sólo se permite lectura si el `realpath` final permanece contenido y el destino es `.md` regular dentro de la raíz; de lo contrario se rechaza

### Requirement: Errores, vacíos y estados de carga

La ruta `/docs` SHALL distinguir cargando, vacío, `project-not-configured`, `docs-root-missing`, `docs-root-not-directory`, `docs-root-unreadable`, `docs-root-outside-project`, error de red, error de contenido y sin resultados de filtro; MUST ofrecer reintentar, limpiar filtro, revisar Ajustes o configurar `docsPath`, según el caso; MUST no borrar otros paneles ni ocultar errores.

#### Scenario: Raíz docs inexistente

- **WHEN** no existe `docsPath` ni `docs/`
- **THEN** `/docs` muestra un estado vacío explicando qué carpeta busca y cómo crearla o configurar `docsPath`, sin error global

#### Scenario: Falla temporal de API o lectura

- **WHEN** la lista o el contenido no puede cargarse por permisos, red o error del servidor
- **THEN** se muestra error accionable y reintento; el resto de la aplicación permanece disponible

#### Scenario: Filtro sin coincidencias

- **WHEN** el usuario filtra por nombre o ruta sin coincidencias
- **THEN** se muestra `sin resultados`, se conserva el filtro y se ofrece limpiarlo; no se confunde con documentación vacía

### Requirement: Ruta /docs y navegación

El frontend SHALL exponer ruta `/docs`, enlace en sidebar, lista con icono/nombre/ruta/tamaño/mtime y acción abrir; MUST filtrar local o remotamente por nombre/ruta; MUST recargar al cambiar perfil activo o `docsPath`; MUST preservar enlaces profundos a `/docs` si el router los soporta; MUST no requerir ejecutar comandos manualmente.

#### Scenario: Abrir documentación desde sidebar

- **WHEN** el usuario navega a `/docs` desde sidebar con perfil activo
- **THEN** se cargan documentos del perfil activo, puede abrir uno en el visor y puede volver a la lista

#### Scenario: Cambiar perfil

- **WHEN** el usuario cambia `activeProfileId`
- **THEN** lista, contenido abierto, filtros, errores y metadatos se reinician o recargan para el perfil nuevo sin mostrar documentos del perfil anterior

#### Scenario: Buscar documento

- **WHEN** el usuario escribe parte del nombre o ruta
- **THEN** la lista muestra sólo coincidencias, sin reproducir animaciones ni perder el documento abierto innecesariamente

### Requirement: Ajustes > Proyecto con Ruta de documentación y Escanear

Ajustes > Proyecto SHALL incluir campo opcional **Ruta de documentación** para `docsPath`, placeholder que indique por defecto `docs/`, ayuda con ruta relativa o absoluta contenida en el proyecto y botón **Escanear**; MUST permitir guardar valor vacío; MUST no crear la carpeta `docs/`; MUST escanear la carpeta `docs/`, o la ruta actualmente indicada, sin persistir cambios no guardados salvo acción explícita.

#### Scenario: Escanear carpeta por defecto

- **WHEN** `docsPath` está vacío y `<projectPath>/docs` existe con archivos `.md` recursivos
- **THEN** Escanear responde `exists=true`, `readable=true`, `source=autodetected`, `markdownCount` y raíz efectiva segura; no altera `docsPath`

#### Scenario: Escanear ruta configurada inexistente

- **WHEN** `docsPath` apunta a una carpeta inexistente
- **THEN** Escanear responde `exists=false`, error `docs-root-missing`, `source=configured`, con instrucción para crear la carpeta o corregir la ruta; no la crea

#### Scenario: Escanear permisos o archivo en vez de carpeta

- **WHEN** la raíz no es legible o apunta a un archivo
- **THEN** Escanear muestra `docs-root-unreadable`, `docs-root-not-directory` o `docs-root-unreadable` con acción corregir permisos/ruta; no falla global

### Requirement: API de documentación Markdown

El backend SHALL exponer `GET /api/tests/docs`, `GET /api/tests/docs/content?name=<ruta-relativa>` y `POST /api/tests/docs/scan`, scopeado por perfil activo (`X-Profile-Id` cuando exista); MUST devolver metadatos, lista o contenido `.md`, `source`, `root`, `docsPath`, `exists`, `readable`, `markdownCount`, `status`, `message`, `error`; MUST rechazar raíces arbitrarias no contenidas en `projectPath`.

#### Scenario: Listar documentos

- **WHEN** se solicita `GET /api/tests/docs` para perfil con `docsPath` configurado o autodetectado
- **THEN** `files[]` contiene `name`, `path`, `relativePath`, `size`, `mtime`, `extension`, `origin`; `markdownCount` coincide con `files.length`; `source`, `docsPath`, `exists`, `readable`, `status`, `error`, `message` permiten UI accionable

#### Scenario: Obtener contenido

- **WHEN** se solicita `GET /api/tests/docs/content` con `name` válido `.md`
- **THEN** responde `content`, `name`, `path` relativa, `relativePath`, `size`, `mtime`, `source`, `encoding=utf-8`, `docsPath`, `rootSource`; en error responde status apropiado y `error` estable sin contenido

#### Scenario: Escanear

- **WHEN** se ejecuta Escanear con `docsPath` vacío o una ruta contenida en `projectPath`
- **THEN** se valida existencia, `isDirectory`, permisos de lectura, `realpath`, containment, cantidad de `.md`, origen `configured`/`autodetected`, `root`, `docsPath`, `source`, `status`, `message`, `error`; no se guarda `docsPath` implícitamente

### Requirement: Compatibilidad con perfiles existentes

El sistema SHALL tratar `docsPath`, `testReportEnabled`, `testReportPath`, `markdownReport` y demás metadatos nuevos como aditivos; MUST no exigir migración; MUST preservar campos desconocidos al guardar configuración; MUST no cambiar rutas ni comportamiento existentes cuando no se usa la documentación Markdown.

#### Scenario: Perfil sin nuevos campos

- **WHEN** un perfil `profiles/<id>/config.json` sólo contiene los campos actuales
- **THEN** `docsPath` se considera autodetectado, no se generan docs, no se agrega reporte Markdown y las acciones existentes permanecen

#### Scenario: Guardar configuración sin tocar docsPath

- **WHEN** el usuario guarda Ajustes > Proyecto sin modificar **Ruta de documentación**
- **THEN** `docsPath` conserva su valor previo o permanece ausente/vacío; `projectPath`, `envPath`, `playwrightCmd`, `pytestCmd`, `evidence`, `runtimeApps`, `txtFolderPath`, `jsonDataPath` y otros campos no se pierden

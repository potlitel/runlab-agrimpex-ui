# Spec Delta

## Purpose

Permite adjuntar reportes Markdown generados por pruebas a cada corrida, exponerlos de forma segura y abrirlos o descargarlos sin afectar el resultado de la corrida.

## ADDED Requirements

### Requirement: Configuración opcional por perfil

El sistema SHALL leer `testReportEnabled` booleano opcional y `testReportPath` opcional en `profiles/<id>/config.json`; ausente o `false` MUST desactivar descubrimiento; ausente o vacío `testReportPath` MUST usar patrones convencionales cuando `testReportEnabled=true`; los valores nuevos MUST ser aditivos y no romper perfiles existentes.

#### Scenario: Perfil sin nuevos campos

- **WHEN** un perfil existente no define `testReportEnabled`
- **THEN** no se busca ni se adjunta ningún reporte Markdown; no se requiere migración

#### Scenario: Activar reporte sin ruta

- **WHEN** `testReportEnabled=true` y `testReportPath` está vacío o ausente
- **THEN** al finalizar la corrida se busca un `.md` con patrones convencionales dentro de `projectPath`, sin fallar si no existe

#### Scenario: Ruta configurada

- **WHEN** `testReportEnabled=true` y `testReportPath` contiene una ruta o patrón no vacío
- **THEN** se usa `testReportPath` como fuente preferente en lugar de los patrones convencionales

### Requirement: Resolución segura de testReportPath

`testReportPath` SHALL resolverse contra `projectPath` si es relativo; rutas absolutas MUST aceptarse sólo si permanecen contenidas en `projectPath`; MUST soportar un archivo `.md`, una carpeta o un patrón/glob `.md`; MUST rechazar NUL, traversal `..`, rutas fuera de la raíz, symlinks externos, extensiones no `.md`, destinos no regulares y patrones que puedan escapar de la raíz.

#### Scenario: Archivo .md explícito

- **WHEN** `testReportPath=reports/resultado.md` existe dentro de `projectPath`
- **THEN** ese archivo es candidato si `.md`, legible y su `realpath` permanece contenido

#### Scenario: Carpeta explicita

- **WHEN** `testReportPath=reports/markdown` es una carpeta dentro de `projectPath`
- **THEN** se buscan archivos `.md` recursivamente dentro de esa carpeta; symlinks externos se omiten

#### Scenario: Patrón explicito

- **WHEN** `testReportPath=reports/**/*.md` o `test-results/*.md`
- **THEN** sólo se consideran archivos `.md` que coincidan y permanezcan contenidos en `projectPath`

#### Scenario: Traversal o escape

- **WHEN** `testReportPath` es `../x.md`, `/tmp/x.md`, `reports/../../x.md`, una ruta con NUL o un symlink que resuelve fuera de `projectPath`
- **THEN** no se lee ni copia nada fuera de la raíz; se registra diagnóstico no bloqueante

### Requirement: Descubrimiento al finalizar una corrida

Al finalizar Playwright, si `testReportEnabled=true`, el sistema SHALL buscar `.md` generado según `testReportPath` o patrón; si hay múltiples, MUST elegir el más recientemente modificado, con desempate por ruta lexicográfica; MUST excluir `.git`, `node_modules`, `docs`, `dist`, `build`, `openspec`, assets propios del reporte y archivos no `.md`; MUST no bloquear ni fallar la corrida si no hay match, no se puede leer, no existe la ruta o ocurre un error de escaneo.

#### Scenario: Reporte Markdown generado

- **WHEN** la suite crea `reports/test-report.md` durante una corrida con `testReportEnabled=true`
- **THEN** al finalizar se localiza el `.md`, se adjunta a la corrida y se conservan metadatos; el resultado de tests no cambia

#### Scenario: No hay reporte Markdown

- **WHEN** `testReportEnabled=true` y no existe `.md` candidato
- **THEN** la corrida termina con su resultado normal; `markdownReport` queda ausente o `null`; `markdownReportError=not-found` o `markdownReportStatus=not-found` puede registrarse; no se muestra **Ver Reporte (MD)**

#### Scenario: Error no bloqueante

- **WHEN** el escaneo o copia falla por permisos, contenido parcial, symlink, tamaño o error de E/S
- **THEN** la corrida conserva su `summary`, `tests`, `reportId` y eventos `execution:completed`/`execution:aborted`; sólo faltan metadatos Markdown y hay diagnóstico no bloqueante

### Requirement: Publicación segura del reporte Markdown

Si se encuentra `.md`, el sistema SHALL copiarlo a assets privados del reporte bajo `assets/markdown/` o exponerlo por endpoint autenticado/perfil scopeado equivalente; MUST no seguir symlinks fuera de la raíz; MUST no inyectar HTML; MUST conservar el `.md` original sin modificarlo; MUST evitar sobrescribir otros assets; MUST sanitizar nombre y resolver colisiones; MUST aplicar límite máximo de tamaño documentado.

#### Scenario: Copiar reporte a assets

- **WHEN** se encuentra `reports/test-report.md` y el límite de tamaño lo permite
- **THEN** se copia a `<reportAssetsDir>/markdown/<nombre-seguro>.md`, se registra `assetPath=markdown/<nombre-seguro>.md`, y la URL sirve el contenido Markdown desde el perfil y reporte correctos

#### Scenario: Nombre inseguro o colisión

- **WHEN** el nombre contiene separadores, `..`, NUL, espacios o coincide con otro asset
- **THEN** se usa un nombre base sanitizado o sufijo numérico dentro de `markdown/`; no se sobrescribe contenido existente ni se sale del assets root

#### Scenario: Symlink o contenido inseguro

- **WHEN** el `.md` es symlink externo o no puede verificarse containment
- **THEN** no se copia; no se sirve por endpoint; no se renderiza como HTML

### Requirement: Metadatos asociados al reporte

Si existe reporte Markdown, el reporte SHALL incluir `markdownReport` con `name`, `assetPath`, `size`, `mtime`, `source`, `originalName`, `contentType`, `origin`, `sourcePattern`, `relativeSourcePath`, `createdAt` si se conocen; MUST exponer `markdownReportPath`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource`; MUST incluir metadatos en listado y detalle.

#### Scenario: Metadatos disponibles

- **WHEN** se adjunta un `.md`
- **THEN** `markdownReport.name`, `markdownReport.assetPath`, `markdownReport.size`, `markdownReport.mtime`, `markdownReport.source`, `markdownReport.contentType=text/markdown`, `markdownReport.origin`, `markdownReport.sourcePattern`, `markdownReport.relativeSourcePath` y `markdownReport.createdAt` quedan guardados en el JSON del reporte y visibles por API cuando existan

#### Scenario: Perfil y reporte correctos

- **WHEN** dos perfiles o reportes tienen nombres de archivo Markdown iguales
- **THEN** cada `assetPath`/URL resuelve contra `req.profile.reportsDir` del perfil activo y `reportId` correcto; no se cruzan contenidos

#### Scenario: Metadatos ausentes

- **WHEN** `size`, `mtime`, `originalName`, `origin`, `sourcePattern`, `relativeSourcePath` o `createdAt` no se conocen
- **THEN** se omite el campo o se muestra `—`; no se inventa contenido

### Requirement: API y frontend para ver o descargar Markdown

El frontend SHALL mostrar **Ver Reporte (MD)** en Historial y Detalle del Reporte cuando `markdownReport`, `markdownReportPath`, `summary.markdownReport`, `summary.markdownReportPath`, `assetPath`, `markdownReportName` o alias permitan resolver un `.md`; MUST abrir el visor con contenido, metadatos, copiar y descargar; MUST conservar JSON, HTML, PDF y acciones existentes; MUST no mostrar botón si no hay `.md`; MUST ofrecer **Descargar MD**.

#### Scenario: Reporte con Markdown asociado

- **WHEN** un reporte tiene `markdownReport.assetPath` o `markdownReportPath`
- **THEN** **Ver Reporte (MD)** abre el visor con el contenido `.md`; **Descargar MD** o descarga desde el visor baja el archivo; acciones existentes permanecen

#### Scenario: Reporte sin Markdown asociado

- **WHEN** no hay `.md` asociado o `testReportEnabled` era `false`
- **THEN** **Ver Reporte (MD)** no aparece; no se crea un placeholder Markdown; acciones existentes no se alteran

#### Scenario: Falla al abrir Markdown

- **WHEN** la URL de asset devuelve 404, 403, error de red o contenido vacío
- **THEN** el visor muestra error accionable y reintento; no se muestra contenido de otro reporte ni se rompe el detalle

### Requirement: Compatibilidad y observabilidad

El cambio SHALL ser backward-compatible; MUST no cambiar `summary`, `tests`, `reportId`, `timestamp`, `project`, `evidenceEnv`, `summary.previewImage`, assets Playwright ni eventos Socket.io; MUST no emitir secretos, contenido Markdown, rutas externas, variables de entorno ni claves en logs; MUST registrar diagnóstico seguro con `reportId`, `profileId`, `reason`, `source`, `mtime`, `size`, `path` relativa; MUST no reutilizar outputs ajenos.

#### Scenario: Consumidor actual

- **WHEN** un consumidor ignora los nuevos campos `markdownReport`, `markdownReportPath`, `markdownReportError`, `markdownReportStatus`, `markdownReportDiagnostic`, `summary.markdownReport`, `summary.markdownReportPath`, `testReportEnabled`, `testReportPath`, `docsPath`
- **THEN** el consumidor sigue leyendo reportes, summaries, tests, attachments, JSON, HTML, PDF, descargas y eventos existentes sin cambios

#### Scenario: Logs sin datos sensibles

- **WHEN** el escaneo encuentra errores
- **THEN** los logs no incluyen contenido completo del Markdown, secretos, variables `evidenceEnv`, claves, `.env`, tokens ni rutas reales fuera de la raíz permitida

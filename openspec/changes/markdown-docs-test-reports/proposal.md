# Proposal

## Why

Los proyectos de pruebas suelen documentar procedimientos, evidencia y resultados en archivos Markdown, pero RunLab no ofrece una vista profesional ni una convención uniforme para descubrirlos ni para adjuntar reportes Markdown generados por suites. Se necesita acceder a esa documentación sin salir del perfil activo ni sacrificar la seguridad de las rutas.

## What Changes

- Añadir un visor reutilizable `MarkdownViewer` (modal o panel lateral) con renderizado seguro de `.md`, títulos, párrafos, listas, listas de tareas, blockquotes, tablas, enlaces, bloques de código e inline code, con estilos tipográficos `prose` y modo oscuro/claro acorde al tema.
- Mostrar metadatos del archivo: nombre, ruta relativa, tamaño, fecha de modificación y origen; acciones para copiar contenido, copiar ruta, descargar y recargar.
- Añadir convención de documentación `docsPath` opcional por perfil. Si no está definida, autodetectar `<projectPath>/docs`. Permitir rutas absolutas o relativas al `projectPath`, siempre contenidas en `projectPath` y verificadas con `realpath`.
- Crear `GET /api/tests/docs` para listar `.md` recursivamente, incluyendo subcarpetas, con metadatos y rutas relativas; crear `GET /api/tests/docs/content` (o endpoint equivalente) para obtener contenido de un archivo `.md` específico sin permitir traversal, acceso fuera de la raíz ni lectura de symlinks externos.
- Añadir ruta `/docs` y entrada de sidebar. Listar documentos, buscar/filtrar por nombre o ruta y abrirlos en `MarkdownViewer`.
- Añadir en Ajustes > Proyecto el campo opcional **Ruta de documentación**, placeholder que indique que por defecto usa `docs/`, y botón **Escanear** que valida existencia, permisos, cantidad de `.md`, origen `configured`/`autodetected` y error accionable.
- Añadir por perfil `testReportEnabled` booleano opcional y `testReportPath` opcional. `testReportPath` podrá apuntar a un `.md`, una carpeta o un patrón/glob de reportes Markdown; si no se define, usar una lista explícita de ubicaciones y patrones no ambiguos acordados en diseño, siempre dentro del `projectPath`.
- Al finalizar una corrida Playwright, si `testReportEnabled` está activo, localizar el `.md` generado según `testReportPath` o el patrón configurado/por defecto, ambos acotados a la raíz del proyecto; copiar el reporte a `assets/markdown/` o exponerlo vía endpoint seguro asociado al reporte. Conservar metadata `markdownReport`/`markdownReportPath`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource`, y diagnóstico no bloqueante si no existe o no se puede leer.
- En Historial/Detalle del Reporte mostrar **Ver Reporte (MD)** cuando exista un `.md` asociado, abriendo `MarkdownViewer`, y conservar acciones existentes de descarga y demás formatos. Si no hay reporte Markdown no mostrar el botón.
- Persistir `docsPath`, `testReportEnabled`, `testReportPath` en `profiles/<id>/config.json` sin romper perfiles existentes; valores ausentes mantienen el comportamiento actual.

## Capabilities

### New Capabilities

- `markdown-docs`: descubrimiento recursivo, configuración, metadatos, seguridad, ruta `/docs`, filtros y visualización de documentación Markdown por perfil.
- `markdown-test-reports`: descubrimiento y adjunto opcional de reportes `.md` generados por pruebas, exposición segura al perfil/reporte, acciones de ver/descargar y degradación sin bloquear corridas.

### Modified Capabilities

<!-- None. Existing tests-page and execution-dashboard requirements remain unchanged; the new Markdown capabilities are additive. -->

## Impact

- **Frontend (`runlab-agrimpex-ui`)**: nuevo `MarkdownViewer`, API client `docsApi`, ruta `/docs`, sidebar, `Config` extendido, Ajustes > Proyecto, Historial/Detalle de reportes, tipos `MarkdownFile`, `MarkdownDocument`, `MarkdownReportAttachment`, estilos `prose`, tests unitarios y E2E sugeridos. Dependencia propuesta: `react-markdown`, `remark-gfm`; highlighting de sintaxis opcional con un plugin `rehype-*` verificado al implementar. Estilos Tailwind `prose` según plugins instalados en el proyecto.
- **Backend (`runlab-agrimpex-api`, Express + Socket.io)**: `profileManager.DEFAULT_CONFIG`, `routes/config` para aceptar y preservar campos, `routes/tests` o router `docs`, resolución segura de `docsPath`, `services/playwrightRunner.js`, `services/profileManager`, serialización de reportes, tests Node contra traversal, symlinks, `.md` recursivos, ausencia de reporte, errores y concurrencia. No se cambia el contrato existente para perfiles sin los nuevos campos.
- **Compatibilidad**: aditivo; perfiles sin `docsPath`, `testReportEnabled`, `testReportPath` conservan comportamiento; corridas sin `.md` no fallan; endpoints existentes permanecen.
- **Seguridad**: allowlist de extensiones `.md`, resolución `path.resolve`, verificación `realpath`, containment con `path.sep`, rechazo de traversal y symlinks externos, sanitización del renderizado Markdown, sin `dangerouslySetInnerHTML`, límites de tamaño/cantidad y errores sin revelar rutas fuera de la raíz.

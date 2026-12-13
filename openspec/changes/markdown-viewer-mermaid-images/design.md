# Design

## Context

Ver `proposal.md` (Why) y `specs/markdown-viewer/spec.md` (requisitos). Estado actual verificado que condiciona el diseño:

- `MarkdownViewer` (`src/features/docs/markdown-viewer.tsx`) es compartido por tres orígenes: `DocsPage` (`docsApi.getContent`, `relativePath` relativo a la raíz de documentación y `rootRelative` disponible en `DocsContentResponse`), `ReportMarkdownViewer` (`assetPath` tipo `markdown/<nombre>.md`, URLs con `reportsApi.assetUrl`) y `ProjectContextCard` (README en la raíz del proyecto vía `testsApi.getFile('README.md')`, `relativePath='README.md'`).
- El mapa `markdownComponents` es un objeto estático a nivel de módulo: `code` resalta sintaxis, `img` deja el `src` tal cual (ya con `loading='lazy'` y `max-w-full`), `pre`/`blockquote`/`table` delegan en CSS. Cualquier resolución por origen necesita cerrar sobre props, así que el mapa pasa a construirse por instancia.
- En `src/styles/index.css` ya existen reglas `.markdown-viewer .prose` para blockquote (fondo `var(--muted)` sólido, `border-left-color: var(--primary)`, padding `0.75rem 1rem`, comillas anuladas) y tablas (bordes `var(--border)`, padding de celda, `th` con fondo `var(--muted)`, zebra). El trabajo de estilos es ajustar tokens, no crear el sistema.
- Seguridad vigente: `skipHtml`, `urlTransform=safeMarkdownUrlTransform` (`src/features/docs/markdown-utils.ts`: permite `http`/`https`/`mailto`/relativas, rechaza `data:`, `//`, esquemas peligrosos y controles), sin `rehype-raw`. Copiar/descargar usan el `content` crudo y no deben cambiar.
- Tema: `useTheme()` (`src/context/theme-provider.tsx`) expone `resolvedTheme: 'light'|'dark'` (resuelve `system`), que es justo lo que necesita Mermaid.
- API hermana verificada: `GET /api/tests/docs/content` solo sirve `.md` en JSON; el patrón de assets reutilizable está en `GET /api/reports/:id/assets/*` (`runlab-agrimpex-api/routes/reports.js`: contención `assetsRoot + sep`, `realpathSync`, `isFile`, `res.sendFile`) y la resolución de raíces en `services/markdownDocs.js` (`resolveDocsRoot`). `middleware/resolveProfile.js` toma `X-Profile-Id` y, en su ausencia, el perfil activo — las peticiones `<img>` no pueden enviar header, igual que hoy con los assets de reportes.
- Documentación de la librería consultada vía Context7 (`/mermaid-js/mermaid`): `initialize({ startOnLoad: false, theme, securityLevel })`, `await mermaid.render(id, definición)` devuelve `{ svg }`, y con `securityLevel` distinto de `loose` el SVG se sanitiza internamente (DOMPurify); `theme: 'default' | 'dark'` son temas nombrados válidos. La versión exacta a fijar se confirma en la primera tarea de implementación (compatibilidad React 19/TS/Vite y tipos).

## Goals / Non-Goals

**Goals:**

- Renderizar `language-mermaid` como SVG tematizado sin romper el render seguro ni el `code`/`pre` existentes, con *fallback* al código fuente ante cualquier fallo.
- Resolver imágenes relativas contra la carpeta del `.md` en los tres orígenes, con un endpoint nuevo acotado en la API para Docs/proyecto y el endpoint de reportes existente para reportes.
- Dejar blockquotes/tablas con el acabado pedido reutilizando las reglas CSS ya presentes, y cargar Mermaid solo cuando hace falta.

**Non-Goals:**

- Copiar imágenes referenciadas dentro de los assets de un reporte (runner), reescribir `.md`, añadir highlighting HTML crudo, virtualizar documentos grandes ni cambiar el modelo de perfil de la API.

## Decisions

### D1. Mermaid directo con `import()` diferido, sin librería wrapper

Nuevo componente `MermaidDiagram` en `src/features/docs/markdown-mermaid.tsx`. La librería `mermaid` se carga con `await import('mermaid')` dentro de un `useEffect`, cacheando la promesa a nivel de módulo, y el componente solo se monta cuando hay un bloque `language-mermaid`. Inicialización única por tema: `mermaid.initialize({ startOnLoad: false, theme: resolvedTheme === 'dark' ? 'dark' : 'default', securityLevel: 'strict', suppressErrorRendering: true })`; render con `mermaid.render(id, source)` usando un id único (de `useId` saneado + contador) y volcado del `{ svg }` sobre el contenedor propio vía ref (`innerHTML` programático sobre un nodo dedicado, nunca sobre contenido del documento). Cancelación al desmontar/cambiar fuente o tema para evitar escrituras obsoletas, y serialización de renders concurrentes tras un cambio de tema (la inicialización es global).

*Alternativas descartadas*: `react-mermaid`/wrappers (dependencia extra sin control fino de carga diferida, tema y *fallback*; compatibilidad con React 19 a verificar sin beneficio claro); `rehype-mermaid` u otros *plugins* de parseo (renderizan en tiempo de parseo inyectando HTML, en tensión con la postura `skipHtml`/sin-HTML del visor); *iframe* con `srcdoc` (resuelve el saneamiento pero rompe tamaño/tema y añade complejidad).

### D2. Interceptación en `code`, con `pre` sin envolver el diagrama

El componente `code` del mapa detecta `(?:^|\s)language-mermaid` (sobre la misma extracción de texto actual) y devuelve `<MermaidDiagram source>`; el componente `pre` detecta ese hijo marcado (p. ej. `data-mermaid-block`) y en ese caso renderiza un `<div>` contenedor en lugar de `<pre>`, para que el diagrama no herede el estilo de bloque de código oscuro. Si el render falla, `MermaidDiagram` muestra el *fallback*: un `<pre><code>` con la fuente tal cual, reutilizando los estilos actuales. El código *inline* (sin clase de lenguaje) no se ve afectado.

### D3. Resolución de imágenes con prop opcional inyectada por origen

`MarkdownViewerProps` gana `resolveImageUrl?: (src: string, context: { documentPath?: string }) => string | undefined`. El mapa de componentes pasa a construirse dentro del visor (`useMemo` sobre el resolver) en vez de ser estático. El componente `img` calcula `resolveImageUrl?.(src, { documentPath: resolvedPath }) ?? src` y añade `decoding='async'` y `className='h-auto max-w-full rounded-lg shadow-md'`, conservando `alt`/`title`/`loading='lazy'`.

La lógica de rutas vive en `markdown-utils.ts` como helper puro y testeable: normaliza `\`→`/`, rechaza esquemas peligrosos, `//`, rutas absolutas y de unidad Windows (esos casos no se resuelven: se deja el `src` seguro actual o vacío según `safeMarkdownUrlTransform`), resuelve `.`/`..` contra la carpeta del documento y devuelve `null` si `..` escapa de la raíz. Cada origen construye su URL:

| Origen | Base de resolución | Constructor de URL |
|---|---|---|
| Docs (`DocsPage`) | `rootRelative` + carpeta de `relativePath` dentro de la raíz docs | `testsApi.assetUrl(ruta)` (nuevo, patrón espejo de `reportsApi.assetUrl`) |
| README (`ProjectContextCard`) | carpeta de `relativePath='README.md'` (raíz del proyecto) | `testsApi.assetUrl(ruta)` |
| Reporte (`ReportMarkdownViewer`) | carpeta de `assetPath` (p. ej. `markdown/`) | `reportsApi.assetUrl(reportId, ruta)` |

Devolver `undefined` mantiene el comportamiento actual (externas/ya absolutas intactas), así la prop es retrocompatible y los tres consumidores deciden.

### D4. Endpoint nuevo `GET /api/tests/assets/*` acotado al `projectPath`

En `runlab-agrimpex-api`, ruta servida bajo el *scope* de perfil existente (mismo `resolveProfile`: header `X-Profile-Id` o, para `<img>`, fallback a perfil activo como en reportes). Raíz: `projectPath` del perfil (`resolveDocsRoot` aporta `projectRoot`). Pasos, espejo de `routes/reports.js` y `services/markdownDocs.js`: rechazar vacío/NUL, `path.resolve(root, rel)` con contención `root + sep`, `realpathSync` con la misma contención (corta symlinks externos), exigir archivo regular y extensión de imagen en *allowlist* (`.png .jpg .jpeg .gif .webp .avif .svg`), servir con `res.sendFile` + `Content-Type` por extensión y `X-Content-Type-Options: nosniff`; para `.svg`, además `Content-Security-Policy: sandbox` (el SVG no debe ejecutar script si se navega directo). Errores JSON `{ error }` con 400/403/404 como el endpoint de reportes. No se refactoriza el endpoint de reportes.

*Alternativa descartada*: servir bajo la raíz docs (`/tests/docs/assets/*`) — dejaría fuera las imágenes del README, que viven en la raíz del proyecto; la raíz única `projectPath` cubre Docs (docs está contenido en el proyecto por construcción) y README.

### D5. Estilos: una sola fuente en `src/styles/index.css`

Se ajustan las reglas `.markdown-viewer .prose` existentes en lugar de duplicar utilidades en el TSX (evita la pelea con `@tailwindcss/typography`): blockquote pasa a `background: color-mix(in oklab, var(--muted) 50%, transparent)` (equivalente a `bg-muted/50`), `border-left: 4px solid var(--primary)` explícito (hoy solo se fija el color), manteniendo padding, radio y comillas anuladas. Las tablas ya cumplen bordes/`th` con fondo/padding — se verifican visualmente y solo se corrige lo que falle, incluido que el contenedor `markdown-table-scroll` tenga su CSS de scroll horizontal. Se añade una clase contenedora para el diagrama (`.mermaid-block`: `overflow-x: auto`, borde `var(--border)`, fondo `var(--card)`, radio, padding, y `svg { max-width: 100%; height: auto; }`).

### D6. Estrategia de tests según capa

- *Unitarios UI (vitest)*: helpers de resolución de rutas (Docs/README/reporte, escapes `..`, absolutas, esquemas) y `testsApi.assetUrl` (codificación por segmento, espejo de `reportsApi.assetUrl`); `MarkdownViewer` con `vi.mock('mermaid')` (jsdom no puede ejecutar el render real): intercepta `language-mermaid` y no los demás lenguajes, *fallback* a código ante error del mock, `img` con resolver inyectado, `loading=lazy` y clases, y blockquote/tabla presentes.
- *API (node --test en `runlab-agrimpex-api`)*: sirve imagen válida bajo `projectPath` con/sin header (perfil activo), rechaza traversal/`%2e%2e`, absoluto, no-imagen, directorio, symlink externo y raíz sin configurar; cabecera CSP en `.svg`.
- *Build*: `npm run build` y comprobación de que Mermaid queda en un *chunk* diferido no incluido en la entrada inicial.

## Risks / Trade-offs

- [Inicialización global de Mermaid y renders concurrentes tras cambio de tema] → Inicializar una vez por tema, serializar renders, ids únicos por diagrama y cancelación de efectos obsoletos; ante duda, *fallback* a código visible.
- [Inyección vía etiquetas del diagrama (SVG/HTML en labels)] → `securityLevel: 'strict'` (la librería sanitiza el SVG resultante) + `suppressErrorRendering: true`; nunca `loose`. El volcado es sobre un contenedor dedicado, no sobre HTML del documento.
- [`<img>` no puede enviar `X-Profile-Id`: con perfil activo del servidor distinto del perfil del visor, la imagen puede dar 404] → Mismo patrón ya aceptado en assets de reportes (`resolveProfile` con fallback a perfil activo); se documenta y se prueba la ruta con header vía cliente. Cambiar el modelo de perfil queda fuera de alcance.
- [El endpoint expone cualquier imagen bajo `projectPath` dentro de una app de red confiable sin auth] → Mitigado con *allowlist* de extensiones, contención por `realpath`, archivo regular, sin listado de directorios y respuestas de error sin rutas reales.
- [Reuse de `pre` oscuro alrededor del diagrama si la detección falla en una versión futura de `react-markdown`] → Detección por marca explícita del componente y test de estructura (el bloque Mermaid no queda dentro de un `<pre>` de código); el *fallback* sí usa `<pre>` a propósito.
- [Tamaño de la dependencia Mermaid] → `import()` diferido solo si hay bloques Mermaid; verificado en el *build*. Si la versión fijada tuviera incompatibilidad de tipos con TS/React 19, se revisa la versión antes de tocar la arquitectura (tarea 1 de `tasks.md`).
- [Imágenes de reportes referenciadas pero no copiadas a los assets del reporte] → Fuera de alcance (non-goal): responderán 404 y se verá el `alt`, sin romper el documento; queda registrado para un cambio futuro del runner.

## Migration Plan

- Cambio aditivo y retrocompatible: la prop de resolución es opcional y `MarkdownViewer` sin ella se comporta como hoy; no hay migración de datos ni de perfiles.
- Orden de despliegue libre entre API y UI: la API nueva sin UI es inerte; la UI sin API muestra el `alt` de las imágenes relativas (degradación suave, sin errores globales).
- Rollback: revertir la UI (la dependencia sale del *bundle* diferido) y, si se desea, retirar la ruta de la API; no se toca el endpoint de reportes ni el contenido `.md`.

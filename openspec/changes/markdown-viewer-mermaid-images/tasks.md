# Tasks

## 1. Verificación previa y dependencia

- [x] 1.1 Fijar la versión de `mermaid` compatible con React 19/TS/Vite del proyecto (tipos incluidos, temas `default`/`dark` válidos en esa versión según Context7), añadirla a `package.json`/`package-lock.json` y verificar con `npx tsc -b --pretty false` que el proyecto sigue compilando tras la instalación
- [x] 1.2 Confirmar con un fixture real la semántica de las rutas de imagen: localizar (o crear en un perfil de prueba) un `.md` con `![img](terminal-inventory-evidence/listado.png)` y comprobar qué ruta resulta relativa a la carpeta del `.md` en Docs, en `README.md` de proyecto y en un reporte; verificar además que `docsApi.getContent` devuelve `rootRelative` con la raíz de docs relativa al proyecto. Si la semántica difiere de lo especificado, detener y ajustar `specs/` antes de seguir
- [x] 1.3 Localizar en `runlab-agrimpex-api` el montaje de rutas `/api/tests/*`, la resolución del `projectPath` del perfil (p. ej. vía `resolveDocsRoot`) y el patrón de `GET /api/reports/:id/assets/*` a espejar; verificar dejando anotado el archivo exacto donde irá el endpoint nuevo

## 2. API: endpoint de assets de imagen

- [x] 2.1 Implementar `GET /api/tests/assets/*` en `runlab-agrimpex-api`: raíz en el `projectPath` del perfil, contención por `path.resolve` + `realpathSync` (corta traversal y symlinks externos), solo archivos regulares con extensión de imagen permitida (`.png .jpg .jpeg .gif .webp .avif .svg`), `Content-Type` por extensión con `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox` para `.svg`, y errores JSON `{ error }` 400/403/404; verificar con una petición manual contra la API local que una imagen válida bajo el proyecto responde 200
- [x] 2.2 Añadir tests del endpoint (`node --test` en `runlab-agrimpex-api`) para: imagen válida con `X-Profile-Id` y con perfil activo (fallback de `<img>`), traversal (`../`, `%2e%2e`), ruta absoluta, extensión no-imagen, directorio, archivo inexistente, symlink que sale de la raíz y cabecera CSP en `.svg`; verificar que la suite del endpoint pasa

## 3. UI: utilidades de resolución y cliente API

- [x] 3.1 Implementar en `src/features/docs/markdown-utils.ts` el helper puro de resolución de imagen relativa contra la carpeta del documento (normaliza `\`→`/`, resuelve `.`/`..`, devuelve `null` si `..` escapa de la raíz o si la ruta es absoluta/esquema/`//`) y añadir tests unitarios de los casos Docs, README, reporte, escape, rutas absolutas y esquemas peligrosos; verificar con `npx vitest run src/features/docs/markdown-viewer.test.tsx`
- [x] 3.2 Añadir `testsApi.assetUrl(relPath)` en `src/lib/api.ts` espejando la codificación por segmento de `reportsApi.assetUrl` sobre `getApiBaseUrl() + /tests/assets/`, con su test de codificación (espacios, subcarpetas); verificar con la suite de tests del cliente y `npx tsc -b --pretty false`

## 4. UI: diagramas Mermaid

- [x] 4.1 Crear `src/features/docs/markdown-mermaid.tsx` con el componente del diagrama: `import('mermaid')` diferido y cacheado, `initialize({ startOnLoad: false, theme: 'default'|'dark', securityLevel: 'strict', suppressErrorRendering: true })` una vez por tema, `render` con id único tras el montaje, cancelación ante desmontaje/cambio de fuente o tema, *fallback* a `<pre><code>` con la fuente ante cualquier error, y clase contenedora (scroll horizontal, borde, fondo, `svg` responsive) en `src/styles/index.css`; verificar con `npx tsc -b --pretty false`
- [x] 4.2 Integrar en `src/features/docs/markdown-viewer.tsx`: el componente `code` intercepta `language-mermaid` y devuelve el diagrama, el componente `pre` no envuelve ese bloque en el estilo de código oscuro, el tema sale de `useTheme().resolvedTheme` (re-render al cambiar), y el mapa de componentes pasa a construirse por instancia; verificar compilación y que el código no-Mermaid conserva el resaltado actual (test existente de `hljs-keyword`)
- [x] 4.3 Añadir tests del visor con `vi.mock('mermaid')` (sin cargar la librería real en jsdom) y mock/wrapper de `ThemeProvider`: diagrama válido muestra SVG sin `<pre>` de código, diagrama inválido cae al código fuente, otros lenguajes no se interceptan, y el cambio de tema re-renderiza; verificar con `npx vitest run src/features/docs/markdown-viewer.test.tsx`

## 5. UI: imágenes resueltas por origen

- [x] 5.1 Añadir a `MarkdownViewer` la prop opcional `resolveImageUrl(src, { documentPath })` y aplicarla en el componente `img` (conservando `alt`/`title`, `loading='lazy'`, `decoding='async'` y clases `h-auto max-w-full rounded-lg shadow-md`); añadir tests de imagen externa intacta, relativa resuelta vía resolver inyectado y ruta que escapa sin resolver; verificar con `npx vitest run src/features/docs/markdown-viewer.test.tsx`
- [x] 5.2 Cablear el resolver en los tres consumidores: `DocsPage` (`rootRelative` + carpeta de `relativePath` → `testsApi.assetUrl`), `ProjectContextCard` (README en raíz → `testsApi.assetUrl`) y `ReportMarkdownViewer` (carpeta de `assetPath` → `reportsApi.assetUrl`); verificar con los tests existentes de esos componentes (`project-context-card.test.tsx`, suite de reports/docs) y `npm run build`

## 6. Estilos de notas y tablas

- [x] 6.1 Ajustar en `src/styles/index.css` las reglas `.markdown-viewer .prose`: blockquote con fondo `color-mix(in oklab, var(--muted) 50%, transparent)`, `border-left: 4px solid var(--primary)`, padding y sin comillas decorativas; verificar que las reglas de tabla existentes (bordes, `th` con fondo, padding de celda) cumplen y que el contenedor con scroll horizontal de tablas tiene CSS efectivo, sin duplicar utilidades en el TSX; verificar visualmente con un documento fixture (blockquote con `> [!NOTE]`, tabla ancha) en tema claro y oscuro y con `npm run build`

## 7. Verificación integral y documentación

- [x] 7.1 Ejecutar `npm test` y `npm run build` y comprobar en la salida de Vite que `mermaid` queda en un *chunk* diferido separado de la entrada inicial; verificar que no hay regresiones en las suites de docs, reports y execution afectadas
- [x] 7.2 Verificación E2E manual con el fixture de 1.2 en los tres orígenes (Docs, README y reporte) en claro y oscuro: ` ```mermaid ` como gráfico, imágenes cargando desde `/api/tests/assets/...` o `/api/reports/:id/assets/...` sin 404 por ruta, notas y tablas con el acabado esperado, y documento sin Mermaid sin descarga del *chunk* de diagramas (panel de red)
- [x] 7.3 Documentar en `README.md` (sección de render seguro del visor) el soporte Mermaid, la resolución de imágenes por origen y el nuevo endpoint `GET /api/tests/assets/*` con su *allowlist*; verificar buscando la mención en el README y que el render del propio README no se rompe

## Workflow follow-up

- Ejecutar `openspec validate markdown-viewer-mermaid-images --strict` y corregir lo que reporte.
- Coordinar el archivado con `markdown-docs-test-reports` (aún sin sincronizar a `specs/`): al archivar este cambio, comprobar que la capacidad `markdown-viewer` no pisa requisitos del cambio base y que `openspec/specs/markdown-viewer/spec.md` queda íntegra.
- Archivar el cambio solo tras la revisión del usuario; la implementación en `runlab-agrimpex-api` debe desplegarse junto con la UI o antes (orden libre, ver `design.md` → Migration Plan).

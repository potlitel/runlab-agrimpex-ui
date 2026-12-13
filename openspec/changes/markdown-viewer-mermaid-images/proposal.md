# Proposal

## Why

El `MarkdownViewer` actual (`src/features/docs/markdown-viewer.tsx`, sobre `react-markdown` + `remark-gfm`) renderiza los bloques ` ```mermaid ` como código crudo, no resuelve las imágenes con ruta relativa embebidas en los `.md` (el `src` se deja tal cual y el navegador lo pide contra el origen/ruta de la UI), y las notas (blockquotes) y tablas necesitan una pasada visual de acabado premium. Verificado en el código: sí existen ya estilos base para blockquote/tablas en `src/styles/index.css` y `loading="lazy"` en las imágenes, pero no hay render Mermaid ni resolución de rutas, y la apariencia observada en los adjuntos no cumple el acabado esperado.

## What Changes

- **Mermaid**: interceptar en el visor los bloques cuyo `className` es `language-mermaid` y renderizarlos como diagrama SVG en lugar del bloque de código crudo, con tema claro/oscuro según el tema resuelto de la app, render posterior al montaje en el DOM y *fallback* visible al código fuente cuando la librería o la sintaxis del diagrama fallan.
- **Imágenes relativas**: transformar el `src` relativo de `![alt](ruta)` en una URL absoluta resolviéndolo contra la carpeta del `.md` abierto, según el origen del documento:
  - Docs (`/docs`) y README de proyecto: nuevo endpoint de assets de la API acotado al `projectPath` del perfil activo, con *allowlist* de extensiones de imagen y contención por `realpath`.
  - Reportes: endpoint ya existente `GET /api/reports/:id/assets/*`, resolviendo contra la carpeta del `.md` dentro de los assets del reporte.
- **Estilos de notas y tablas**: completar el acabado de `blockquote` (fondo `bg-muted/50`, borde izquierdo `border-l-4 border-primary`, padding, sin comillas decorativas) y de las tablas (bordes `border-border`, cabecera con fondo `bg-muted`, celdas con padding), reutilizando/ajustando las reglas `.markdown-viewer .prose` ya existentes en vez de duplicarlas.
- **Carga y rendimiento**: mantener `loading="lazy"` en las imágenes (con clases `rounded-lg shadow-md max-w-full h-auto`) y cargar la librería Mermaid de forma diferida (`import()` dinámico) solo cuando el documento contiene bloques Mermaid, para no penalizar el *bundle* inicial.
- **Sin cambios de seguridad**: se conserva el render seguro actual (`skipHtml`, `safeMarkdownUrlTransform`, sin `rehype-raw` ni HTML crudo); los esquemas `javascript:`, `data:`, `vbscript:` y `file:` siguen rechazándose también en imágenes resueltas.

> **Decisión de planificación (revisable antes de apply)**: hoy **no existe** un endpoint que sirva imágenes relativas de Docs/proyecto — verificado en `runlab-agrimpex-api`: `GET /api/tests/docs/content` solo devuelve `.md` en JSON y rechaza otros archivos, y el único endpoint de assets es el de reportes. Por eso este cambio incluye crear ese endpoint en la API hermana con el contrato definido en `specs/` y `design.md`. Si se prefiere un alcance solo-UI contra un endpoint futuro, el plan debe ajustarse antes de implementar.

**Non-goals**:

- No copiar las imágenes referenciadas por un `.md` de reporte dentro de los assets del reporte (runner de Playwright): fuera de alcance; en reportes solo se resuelve contra lo que ya exista en sus assets.
- No editar los `.md` de origen ni reescribir sus rutas de imagen.
- No añadir rutas/páginas nuevas ni cambiar la API del visor más allá de la prop opcional de resolución de imágenes.
- No introducir HTML crudo (`rehype-raw`) para Mermaid ni para ningún otro bloque.

## Capabilities

### New Capabilities

- `markdown-viewer`: comportamiento de renderizado del visor Markdown compartido — diagramas Mermaid, resolución de imágenes relativas por origen del documento, acabado visual de blockquotes/tablas y carga eficiente — construido sobre la base segura ya establecida por el cambio `markdown-docs-test-reports` (todavía sin archivar en `openspec/changes/`).

### Modified Capabilities

- Ninguna en `openspec/specs/` (solo existen hoy `execution-dashboard` y `tests-page`, sin requisitos sobre el visor Markdown).

## Impact

- **UI (`runlab-agrimpex-ui`)**: `src/features/docs/markdown-viewer.tsx` (componentes `code`/`pre`/`img`/`blockquote`/`table` y nueva prop de resolución), nuevo componente Mermaid diferido en `src/features/docs/`, helpers de resolución/normalización en `src/features/docs/markdown-utils.ts`, constructores de URL de assets en `src/lib/api.ts`, cableado en `src/features/docs/docs-page.tsx`, `src/features/reports/components/report-markdown-viewer.tsx` y `src/features/execution/components/project-context-card.tsx` (README), ajustes en `src/styles/index.css`, dependencia `mermaid` en `package.json`/`package-lock.json`, y tests (`markdown-viewer.test.tsx` y afines).
- **API (`runlab-agrimpex-api`, repo hermano)**: nuevo endpoint de assets de imagen acotado al `projectPath` del perfil (con tests `node --test`), reutilizando los patrones de contención ya usados por `routes/docs.js` y `routes/reports.js`.
- **Coordinación**: el cambio `markdown-docs-test-reports` sigue en `openspec/changes/` sin sincronizar a `specs/`; esta delta crea la capacidad `markdown-viewer`, por lo que al archivar debe verificarse que no se pisen requisitos entre ambos cambios.
- **Sin cambios BREAKING**: las props actuales de `MarkdownViewer` se conservan; la nueva capacidad de imágenes es aditiva y retrocompatible (sin resolver, una imagen externa o absoluta se comporta como hoy).

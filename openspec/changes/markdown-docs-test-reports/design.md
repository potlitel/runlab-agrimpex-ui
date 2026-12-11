# Design

## Context

- `runlab-agrimpex-ui` usa TanStack Router, React Query, Shadcn/UI, Tailwind CSS v4, Axios con inyección `X-Profile-Id`, perfiles activos y `Config`. `/docs` no existe; sidebar vive en `src/components/layout/data/sidebar-data.ts`. Ajustes > Proyecto está en `ConfigSection`, alimentado por `useConfigSettings`. Existing viewers are raw-file or non-Markdown viewers.
- `runlab-agrimpex-api` usa Express; perfiles en `profiles/<id>/config.json`; `req.profile` viene de `middleware/resolveProfile`; reportes en `req.profile.reportsDir`; assets ya se sirven por `GET /api/reports/:id/assets/*` con containment; `routes/config` escribe `profiles/<id>/config.json`. `services/playwrightRunner.js` crea `reportId`, `runAssetsDir`, `report`, `summary`, `tests`, `attachments`, copia Playwright outputs, emite eventos y escribe `reportsDir/<reportId>.json`.
- `routes/config` actualmente reconstruye `updated`; la implementación MUST hacer `{...prevConfig, ...updated}` y preservar campos no relacionados antes de `writeConfig`, manteniendo `publicConfig`, `resetProjectData`, `projectChanged`, `samePath`, `runtimeApps`, `evidence`, etc.
- `profiles` ya contiene perfiles reales; no se tocan. `docsPath`, `testReportEnabled`, `testReportPath` son ausentes y por lo tanto compatibles.

See `proposal.md` for motivation and `specs/markdown-docs/spec.md`, `specs/markdown-test-reports/spec.md` for requirements.

## Goals / Non-Goals

**Goals:**

- Visor Markdown reutilizable, seguro, responsivo, accesible, con `react-markdown` + `remark-gfm`, `prose`, metadatos y acciones.
- `docsPath` por perfil; raíz `<projectPath>/docs` por defecto; scan recursivo `.md`; contenido seguro; ruta `/docs`; settings con **Escanear**.
- Reportes Markdown opcionales por corrida, no bloqueantes; `testReportEnabled`; `testReportPath`; attach seguro a assets; frontend **Ver Reporte (MD)** + **Descargar MD**.
- Full backward compatibility and secure root containment.

**Non-Goals:**

- No edición de Markdown; no raw HTML; no inyección `dangerouslySetInnerHTML`; no imágenes locales no controladas; no acceso fuera de `projectPath`.
- No scanner global; no docs por perfil fuera de `projectPath`; no auto-crear `docs/`, `testReportPath`, outputs ni reportes; no reescribir el `.md` origen.
- No cambio de auth; no migración obligatoria; no eliminar JSON/HTML/PDF/Playwright assets; no highlighting de sintaxis como requisito inicial; no combinar con PDF integral.
- No prometer serialización entre procesos separados; concurrency safety se limita a no sobrescribir, no pisar assets y recomendar `testReportPath` explícito cuando suites concurrentes compartan outputs.

## Decisions

### D1. Reutilizar una capa Markdown segura

Crear `MarkdownViewer` presentacional (`open`, `onOpenChange`, `name`, `relativePath`, `size`, `mtime`, `source`, `origin`, `content`, `loading`, `error`, `downloadUrl`, `copyPath`, `onRefresh`, `downloadName`) y wrappers `DocsMarkdownViewer` / `ReportMarkdownViewer`.

Renderer:
```tsx
<div className='prose prose-slate max-w-none dark:prose-invert ...'>
  <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={safeUrlTransform}>
    {content}
  </ReactMarkdown>
</div>
```
Add `react-markdown`, `remark-gfm`, `@tailwindcss/typography`. Register Tailwind v4 typography plugin if accepted after checking current docs; otherwise use scoped `.markdown-viewer` styles. Premium styles cover headings, leading, links, blockquotes, lists, tasks, tables, `pre`, `code`, `kbd`, `hr`, `img`, scrollbars, focus, dark mode. Tables/code get horizontal scroll. Copy uses `navigator.clipboard`, fallback error toast; copy content uses raw Markdown; copy path uses `relativePath` or `name`. Download uses a `Blob` for raw Markdown or `downloadFileWithProfile` for server assets. Downloads use original/sanitized `.md` name. No raw HTML; safe links; `http`, `https`, `mailto`, safe relative links; reject `javascript:`, `data:`, `vbscript:`, `file:`. Images render only with safe URLs; otherwise render inert alt text. Empty, loading, error, retry states. No animation that obscures readiness.

*Alternative considered:* raw `<pre>`, `marked`, `react-syntax-highlighter`, `rehype-highlight`, `rehype-pretty-code`, `dangerouslySetInnerHTML`. Rejected for safety or scope; highlighting can be added later only after verifying package/API and theme.

### D2. API docs separada y servicio compartido

Add `services/markdownDocs.js`, used by routes and test reports. Router `routes/docs.js`, mounted in `server.js` **before** `app.use('/api/tests', ...)` at `app.use('/api/tests/docs', require('./routes/docs'))`, or implement equivalent routes inside `routes/tests`. Profile resolution remains `X-Profile-Id` → active profile.

Endpoints:
- `GET /api/tests/docs` → `DocsListResponse`. Reads saved profile `docsPath`, resolves root, recursively lists `.md`. `files[]`: `name`, `path`, `relativePath`, `size`, `mtime`, `extension='.md'`, `origin`. `path` is root-relative POSIX, `relativePath` aliases `path`, `name` is basename. `root` is canonical in-project root if safe, `rootRelative` project-relative POSIX, `source`, `rootSource`, `configured`, `docsPath`, `projectPath` omitted unless safe, `exists`, `readable`, `markdownCount`, `files`, `status`, `error`, `message`. Missing autodetected `docs/` → `status='docs-root-missing'`, `exists=false`, `files=[]`, `error=docs-root-missing`, not 500. Configured missing root → same + `source='configured'`. Permission errors → `docs-root-unreadable` or `read-error`; outside → `docs-root-outside-project`. Hard scan errors are returned per-file omitted + non-sensitive `warnings`, not partial silent success. Max files/depth/size are documented; truncation sets `truncated=true`, `warning`.
- `GET /api/tests/docs/content?name=<root-relative-posix-md>` → `DocsContentResponse`. `name` must not be `path`. Alias `path` only if `name` absent; still containment checked. Reject absolute paths, `..` segments, NUL, traversal, non-`.md`, non-regular files, extension mismatch, symlink escape. `content`, `name`, `path=relativePath`, `relativePath`, `size`, `mtime`, `source`, `rootSource`, `origin`, `docsPath`, `encoding='utf-8'`. `size` is byte size; `mtime` ISO. Content over `MARKDOWN_MAX_BYTES` (proposed 5 MiB) → `file-too-large`, no partial content. UTF-8 read errors → `read-error`. Errors use stable `error`, safe `message`, appropriate `400`, `403`, `404`, `413`, `500`; never reveal outside-root real paths.
- `GET /api/tests/docs/scan` or `POST /api/tests/docs/scan`. Choose `POST` with JSON `{docsPath?: string}`. `docsPath=''` scans autodetected `docs/`; non-empty candidate is passed as an override for scan only. Candidate relative paths resolve against `projectPath`; absolute inside `projectPath` accepted; reject traversal/outside/symlink escape. Do not read `projectPath` from request; use saved `req.profile`. Do not save `docsPath`. Response same `DocsListResponse`, plus `exists`, `readable`, `isDirectory`, `markdownCount`, `docsPath`, `source`, `root`, `rootRelative`, `status`, `message`, `error`, `projectPathStatus`, `checkedAt`. `GET` may be added as convenience reading saved profile. Scan must not `mkdir`.
  - Frontend `docsApi.scanDocs(docsPath?: string)`.
  - Ajustes calls `docsApi.scanDocs(form.docsPath ?? '')`, shows returned `source`, `exists`, `readable`, `markdownCount`, `message`, `error`, `status`, retry and a link/CTA to create/correct folder or open `/docs`. Currently typed **Ruta de documentación** field uses `docsPath`; placeholder `docs/ (por defecto)`; help says relative or absolute inside project; empty uses `docs/`; save separate. Scan uses current field value, not saved value.

Recursive walk:
```text
scanMarkdownRoot(rootReal, rootReal)
- do not follow symlink dirs/files until realpath check
- reject realpath not inside rootReal
- only real regular files whose original/real basename extension is .md
- output sorted by relativePath
- exclude .git node_modules dist build openspec test-results playwright-report only for test-report auto scan, not docs scan unless documented; docs scan includes all inside docs root
- readdir errors per directory → warning/readable=false, no throw
```
Root validation:
```text
projectPath = trim(config.projectPath)
projectRoot = fs.realpathSync(path.resolve(projectPath)); require directory
rawDocs = trim(config.docsPath ?? '')
configured = rawDocs !== ''
candidate = configured ? rawDocs : 'docs'
source = configured ? 'configured' : 'autodetected'
if candidate has NUL or any '..' segment (`/` or `\`): invalid-path/docs-root-outside-project
if path.isAbsolute(candidate) or path.win32.isAbsolute(candidate):
    lexicalRoot = path.resolve(candidate)
else:
    lexicalRoot = path.resolve(projectRoot, candidate)
require isInside(projectRoot, lexicalRoot)
if exists: realRoot = fs.realpathSync(lexicalRoot); require directory + isInside(projectRoot, realRoot)
else return docs-root-missing with safe lexical checks
```
Path containment:
```text
isInside(root, target) {
  const rel = path.relative(root, target)
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel))
}
```
More strict `target === root || target.startsWith(root + path.sep)`. On Windows compare case according to platform; root already `realpath`. Reject `name` if `path.isAbsolute`, `path.win32.isAbsolute`, NUL, `..`, `.`, empty, backslash conversion issues. Normalize separators `\`→`/` only after rejecting `..` in either separator; reject leading `/`, `C:\`, UNC, `~`. `safeJoin(root, rel)`, then `realpathSync`, verify extension on input and real target, verify `isInside(rootReal, targetReal)`, verify `stat.isFile`. Never `startsWith(root)` without `path.sep`. Content reading race: `lstat`, `realpath`, `stat`, containment before read; errors map safe; re-check size. (No hard claim to eliminate TOCTOU; symlink replacement race noted.)
```
Symlink policy: verify realpath containment; destination `.md`; no reading/listing outside. If symlink inside root to inside `.md`, allowed only after realpath check; no external. Symlink escape → `file-outside-root`/`docs-root-outside-project`, omitted list entry.

### D3. Config por perfil

Extend UI `Config`. Backend `DEFAULT_CONFIG` in `profileManager` adds `docsPath: ''`, `testReportEnabled: false`, `testReportPath: ''` (or leave ausente; reads fall back; tests require absent compatible). New profiles receive empty/false but existing aren't rewritten. API `POST /api/config` reads/writes `docsPath`, `testReportEnabled`, `testReportPath`, with types validation:
```text
docsPath?: string; reject NUL; trim; empty allowed; reject any '..' segment, traversal, roots outside project; absolute inside project allowed. Preserve spaces trimmed. Reject non-string.
testReportEnabled?: boolean; empty from UI converted false; reject non-boolean when provided.
testReportPath?: string; reject NUL; empty allowed; reject traversal/outside/symlink escape at discovery; don't require target exists at save time; don't require `.md` at save time if it may be directory/glob; preserve raw relative/absolute inside project.
```
No secrets added. `docsPath`, `testReportEnabled`, `testReportPath` persist in `profiles/<id>/config.json`. `docsPath` value `''`, not `undefined`, can be saved; absent reads default. Existing unknown fields preserved. UI `EMPTY` gets `docsPath: ''`, `testReportEnabled: false`, `testReportPath: ''`. Frontend only sends fields it received + edited; backend must not turn omitted `docsPath` into `''` accidentally; current `projectPath`, `envPath`, etc. code must preserve previous values when `undefined`, currently `projectPath`, `envPath` are not fallback! New implementation MUST merge `prevConfig` and explicitly preserve `docsPath`, `testReportEnabled`, `testReportPath`, plus existing fields. It must preserve `docsPath=testReport...` absent.
Ajustes > Proyecto adds under **Proyecto y rutas**:
```tsx
<PathField id='docsPath' label='Ruta de documentación' ... placeholder='docs/ (por defecto)' ... />
```
or `Input`, not folder picker only; allow typed relative/absolute. Optional `Explorar` folder picker calls `pick('docsPath','folder')`, but absolute inside project check remains backend. Add `ScanButton`.
Separate **Reportes de pruebas en Markdown** card/section:
```tsx
<Switch id='testReportEnabled' checked={!!form.testReportEnabled} onCheckedChange={...}/>
<Input id='testReportPath' ... placeholder='reports/**/*.md (opcional)' disabled={!form.testReportEnabled} />
```
User only requires config fields; add UI fields for testReportEnabled/testReportPath as proposal implies; keep concise. Existing save flow sends full `form`, no key reset.
`ConfigSection` remounts on `JSON.stringify(settings.config)`; preserve unknown fields in `initial`. Save returns merged config. Invalidation `docs` query key when `docsPath` or profile changes. React Query key `['docs', activeProfileId, docsPath?]`. Profile id included. Content query key `['docs','content',activeProfileId,relativePath,mtime?,size?]`, `enabled`; `refetchOnMount`; refresh calls `queryClient.invalidateQueries`. On profile change close `MarkdownViewer`, clear `activeDoc`, `filter`, `error`, `scanResult`; don't show previous. `docsPath` changes trigger list reload. Save `docsPath=''`.

### D4. Ruta /docs

Add `src/routes/docs.tsx`:
```tsx
export const Route = createFileRoute('/docs')({ component: () => <AuthenticatedLayout><DocsPage/></AuthenticatedLayout> })
```
`DocsPage` in `src/features/docs`. Sidebar `Ejecución` or `Configuración`, title `Documentación`, url `/docs`, icon `BookOpen`. Search Input. List table/card. `activeDoc` root-relative `.md`. On open `MarkdownViewer`. Metadata header; source `configured`/`autodetected`. `docsRootMissing` empty. `noDocuments`. `noResults`. Retry. Profile id query scope. Content fetch `docsApi.getContent(relativePath)`, root-relative name not absolute. Use `DocsListResponse`. `mtime`, `size`. `origin`. Copy/download available in viewer. Don't show raw `<pre>` only.
Download docs raw content if content loaded; if not `GET content` first. Browser `Blob`, `URL.createObjectURL`, anchor `download=name`, revoke.
Content links in rendered Markdown: external links `target='_blank' rel='noreferrer noopener'`; internal `.md` links should open in viewer only after containment check; don't automatically read arbitrary local file. Relative links not resolved unless safe. No raw HTML.
Router generated `routeTree.gen.ts` regenerated by Vite/TanStack; don't hand edit.

### D5. Markdown test reports in PlaywrightRunner

Add per-run `markdownReport = null`, `markdownReportStatus`, `markdownReportError`, `markdownReportDiagnostic`. Read config snapshot once at run start (`docsPath` not needed; `testReportEnabled`, `testReportPath`, `projectPath`, `reportId`, `runAssetsDir`, `reportsDir`, `projectRoot`, `runStartTime=startTime`). `projectPath` realpath; reject missing project path safely. Discovery runs in `finally` or after test JSON processing but before writing `reportsDir/<reportId>.json`, after Playwright `close`, inside `try/catch`; it runs for both `execution:completed` and `execution:aborted`, if `testReportEnabled`, regardless of test outcome. It must not mask existing test results, summary, assets, `reportId`, `jsonOutPath`, `overrideConfigPath`, evidence operations. `jsonOutPath`, `overrideConfigPath`, Playwright outputs remain. Cleanup only own temp files. No `process.exit`.
No generated Markdown requirement for Playwright itself; only discover output produced by project suite.

**Source resolution.** Let `raw = trim(testReportPath ?? '')`. `projectRootReal`. Source `configured` if `raw`, else `autodetected`. `sourcePattern = raw || DEFAULT_TEST_REPORT_PATTERNS`. `relativeSourcePath`, `originalName`, `mtime`, `size`, `createdAt=new Date().toISOString()`, `name`, `assetPath`, `contentType='text/markdown'`.

When `raw` set:
1. Reject NUL, `..` segments, traversal, outside root, invalid patterns. Absolute `.md`, directory or glob inside `projectRoot` allowed; absolute inside `projectRoot` checked before wildcard matching. Relative patterns resolve from `projectRoot`.
2. If raw names a `.md` (no glob chars, extension `.md`):
   - `realSource = fs.realpathSync(resolve(projectRoot, raw))`; require inside projectRoot; regular `.md`; readable; choose it. `relativeSourcePath=project-relative`. `mtime`, `size`. If missing/unreadable → `not-found`, `read-error`, `unreadable`, `not-markdown`, `outside-root` diagnostic. No fallback to other files when explicit source is invalid.
3. If raw names an existing directory: recursively scan directory for `.md`, excluding protected dirs/own run assets; choose newest. Symlink checks. No directory read → diagnostic.
4. Otherwise treat raw as glob `.md`. Scan `projectRoot` (or safe non-glob base prefix inside projectRoot) and match root-relative POSIX paths. Require pattern itself cannot escape. Match `*`, `**`, `?`. Only `.md` results. If pattern has no glob but extension isn't `.md`, diagnostic `not-markdown`. Choose newest match.
When `raw=''`, scan `projectRoot` with `DEFAULT_TEST_REPORT_PATTERNS`. Proposed conventional patterns:
```text
report.md
test-report.md
test-report-*.md
reports/**/*.md
test-results/**/*.md
playwright-report/**/*.md
```
Exclude `.git`, `node_modules`, `docs`, `dist`, `build`, `openspec`, `runAssetsDir`, reportsDir if inside project, generated copies. Require source `realpath` inside projectRoot and `.md`. Choose greatest `mtimeMs`; tie `relativePath.localeCompare`. Do not pick symlinks escaping. Do not pick Markdown that existed and wasn't generated unless it matches conventional patterns and no stronger generated-output evidence; spec only requires finding generated output. If strict generated-only checking is added, require `mtimeMs + tolerance >= runStartTime` for autodetected, while explicit `testReportPath` reads current target. Acceptance tests should state which.

**Attach copy.** `markdownDir=path.join(runAssetsDir,'markdown')`; `safeMkdir`. `originalName=path.basename(sourceRealPath)`. `safeName` sanitizes separators, NUL, `..`, whitespace; preserves `.md` case normalized to `.md`; strip leading dots; default `test-report.md`; collision `name-1.md`, `name-2.md`, ... checking `fs.existsSync`. Never overwrite. `destPath=path.join(markdownDir, safeName)`. Verify `path.realpathSync(markdownDir)`, `isInside`, `destPath` doesn't escape. `fs.copyFileSync(sourceRealPath,destPath)`. Source unchanged. `size=sourceStat.size`, `mtime=sourceStat.mtime.toISOString()`, `name=safeName`, `originalName`, `assetPath='markdown/'+safeName`, `path=assetPath`, `markdownReportPath=assetPath`, `relativeSourcePath`, `source`, `origin='playwright'`, `sourcePattern`, `createdAt`, `sourceName`. `report.markdownReport=metadata`; `report.markdownReportPath=metadata.assetPath`; `report.markdownReportName=metadata.name`; `report.markdownReportSize=metadata.size`; `report.markdownReportMtime=metadata.mtime`; `report.markdownReportSource=metadata.source`; `report.summary.markdownReport=metadata`; `report.summary.markdownReportPath=metadata.assetPath`. `markdownReportStatus='attached'`.
Max `MARKDOWN_REPORT_MAX_BYTES=5*1024*1024`. `MARKDOWN_SCAN_MAX_FILES`, `MARKDOWN_SCAN_MAX_DEPTH`, `MARKDOWN_MAX_BYTES`. Oversize → `too-large`, no copy. Content-partial source (still being written): read/copy error or mtime/size checks produce `not-ready`, no retry unless implemented with bounded wait; do not block run.
Content type `text/markdown; charset=utf-8` in `contentType`, but existing `findAssetsDir` `sendFile` chooses actual response Content-Type by extension. `.md` support must be verified; if Express `sendFile` doesn't set `text/markdown`, set `Content-Type` for `.md`. Requirement says serve Markdown content, not necessarily content type. Add explicit `res.type('text/markdown').sendFile` in a `GET /api/reports/:id/download/markdown` alternative if needed. Copy + existing asset route is preferred.
`GET /api/reports` list must propagate `markdownReport`, `markdownReportPath`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource`, `markdownReportError`, `markdownReportStatus`, `markdownReportDiagnostic`, `summary.markdownReport`, `summary.markdownReportPath`, `id`, `timestamp`, `summary`. Existing summary fields remain. `GET /api/reports/:id` returns full report.

### D6. Frontend report integration

Add `MarkdownReportAttachment` type and optional fields on `ReportSummary`, `ReportListItem`, `ReportDetail`. No breaking removal.
```ts
function getMarkdownReport(report?: ReportListItem | ReportDetail | null): MarkdownReportAttachment | null
```
Accept canonical `markdownReport`; `summary.markdownReport`; `markdownReportPath`; `summary.markdownReportPath`; `markdownReportName`; `assetPath`; `name`. Only resolve `.md`. Return `name`, `assetPath`, `size`, `mtime`, `source`, `origin`, `originalName`, `sourcePattern`, `relativeSourcePath`, `createdAt`, `contentType`.
`reportMarkdownUrl(reportId, attachment)` uses `reportsApi.assetUrl(reportId, assetPath)`. `assetPath='markdown/foo.md'`. If only `markdownReportPath` given and doesn't start `markdown/`, pass asset path as stored; if it starts `assets/`, strip leading `assets/`; if absolute URL http(s), allow only safe external? Canonical generated URLs are API asset URLs; requirement says API asset. `downloadUrl` uses `reportsApi.assetUrl`.
`ReportMarkdownViewer` `content` loaded by `api.get(url, {responseType:'text', headers?})`; X-Profile-Id injected. Axios `responseType='text'`. On content empty, content `''` is valid Markdown; error only on request failure. Requirement says error on contenido vacío; empty `.md` should render empty state, not error? Spec says Falla al abrir when contenido vacío. We can show `Documento vacío` not error. But requirement says error on empty output; choose `Documento Markdown vacío` state. Honesty.
`ReportsList` adds `Ver Reporte (MD)` when `getMarkdownReport(report)`; `Descargar MD`. `onViewMarkdown` not required; local `markdownReportId`. `ReportDetailSheet` adds same. Since list already shows it, detail also.
Buttons preserve `onSelect`, JSON/HTML/PDF, share, export.
Download helper uses `api.get(url, {responseType:'blob'})`, `Blob`, `URL.createObjectURL`, `a.download=name`, revoke; X-Profile-Id injected. `X-Profile-Id` active profile vs report profile id; canonical reports already scope active profile. If report was loaded for active profile, inject current active profile id. `reportId` correct. No new secret.
Fallback `reportsApi.downloadMarkdownUrl(id, assetPath)` raw URL only if implementing server `X-Profile-Id`; prefer helper. `MarkdownViewer.download` for report receives `downloadFn`.
Labels Spanish.

### D7. Tests

Frontend (Vitest + Testing Library):
- `MarkdownViewer`: render headings/table/list/blockquote/code/inline; strikethrough/tasks; dark/prose classes; metadata; copy raw; download name; error retry; safe links; scripts/HTML/`javascript:` inert; malformed; empty; responsive scroll; keyboard; close; reduced motion not required.
- `DocsPage`: list recursive metadata; search; open; empty `docs-root-missing`; empty no docs; no results; errors retry; profile switch clears; `docsPath` reload.
- `ConfigSection`: field `docsPath`; placeholder; empty save; **Escanear** request; result `source`, `exists`, `readable`, `markdownCount`, `status`, `message`, `error`; no implicit save; preserve other fields; testReportEnabled/testReportPath.
- `ReportsList` / `ReportDetailSheet`: show only when `.md` `markdownReport`, summary aliases, `markdownReportPath`, `assetPath`, `markdownReportName`; click opens; download; existing actions; absent hidden; error.
API client tests for `X-Profile-Id`, URL encoding, `responseType`, profile/report scope.
Backend Node `node --test`:
- profile defaults/additive; config roundtrip; unknown field preservation; omitted `docsPath`, `testReportEnabled`, `testReportPath`; validation.
- root `docsPath` absent→`docs/`; relative; absolute inside; empty; source; project missing; outside; `..`; NUL; symlink escape; lexical `startsWith` trap sibling `docs-private`.
- recursive `.md`, `.MD`, subfolders, non-md, mtime,size,path; exclusions; empty; scan no mkdir; readable failure; max; sorting; symlink inside/outside.
- content valid; normalize separators; reject absolute, `..`, `%2e%2e`, NUL, non-md, dir, symlink; `realpath`; containment `root + sep`; no outside reads; `file-too-large`; read error; metadata.
- test report disabled; enabled no match; explicit `.md`; directory; glob; newest+tie; `testReportPath` safety; `.md` case; copy name sanitize/collision; no overwrite; max; source unchanged; original `mtime`,size; `contentType`; `markdownReport`, `markdownReportPath`, aliases, summary; list/detail propagation.
- PlaywrightRunner existing tests remain; test generated `.md`, no block on not-found/unreadable/invalid/symlink/too-large; preserve summary/tests/events/assets/`reportId`; `execution:completed`, `execution:aborted`; report output disabled unchanged.
- API reports asset `.md` scope + traversal containment; correct profile/report; Content-Type `text/markdown`.
- Socket payloads unchanged plus `reportId`, `summary`; no sensitive logs.

Recommended E2E: project `docs/` nested; configure docsPath; /docs search/open/copy/download; autodetect `docs/`; no docs; invalid docsPath rejection; Ajustes scan/save; testReportEnabled + generated `.md`; history + detail **Ver Reporte (MD)** + download; profile isolation; existing report without `.md`.

## Risks / Trade-offs

- **Containment + symlinks + glob complexity** → Reject `..`, NUL, absolute escapes; `realpath` checks after resolution; `root + path.sep`; reject symlink escape; test sibling-prefix, traversal, encoded traversal, Windows separators, UNC, symlink dirs/files, symlink replacement. Strictly eliminating TOCTOU symlink races requires OS-specific openat-style protections; race is documented, not claimed impossible.
- **Concurrent test outputs** → Never overwrite destination; choose source newest + lexicographic tie; no cross-profile/report reuse; recommend explicit `testReportPath`. Suites sharing `projectPath` outputs can race; serializing per profile doesn't solve cross-profile; runs are not globally serialized.
- **Conditional generated output** → No Markdown match is success, not run failure; diagnostic `not-found`; `testReportPath` explicit means missing target diagnostic. Empty `.md` is attachable. Content-partial files may fail `not-ready`, `read-error`, `too-large`; no infinite wait.
- **Safe rendering** → Raw HTML disabled; safe URL transform; no `dangerouslySetInnerHTML`; sanitize downloaded name; rendered links/images don't automatically read arbitrary local files.
- **Tailwind `prose`** → `@tailwindcss/typography` isn't currently shown in `package.json`; verify registration. Scoped styles are fallback.
- **Config overwrite** → `routes/config` currently rewrites `updated`; merge `prevConfig`; preserve unknown fields; omitted new fields retain previous; `undefined` doesn't erase; explicit `''`, `false` can clear. Frontend sends current form + loaded unknown fields.
- **Scale** → `MARKDOWN_MAX_BYTES`, `MARKDOWN_SCAN_MAX_FILES`, `MARKDOWN_SCAN_MAX_DEPTH`, `MARKDOWN_REPORT_MAX_BYTES`, `MARKDOWN_REPORT_SCAN_MAX_FILES`; truncated lists `truncated=true`, `warning`, `error` not silent. Content reads reject oversize.
- **Permissions + platforms** → Check `realpath`, `stat`, read access; don't leak outside paths; output `/` POSIX paths; `path.resolve`, `path.relative`, `path.sep`; Windows drive/UNC, case rules, `path.win32.isAbsolute`, reserved names; don't run as privileged user.
- **Profile + report scope** → Query keys include profile id; `X-Profile-Id`; `reportsDir`, `reportId`, `assetPath` scoped; reset UI; don't use active profile implicitly for rendering content already loaded; verify correct profile.
- **Report schema compatibility** → `markdownReport` optional; summary passthrough has `[key:string]:unknown`, but backend `GET /` must explicitly propagate new fields. `markdownReportPath`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource` aliases. No changes to existing `ReportAttachment`, `evidenceEnv`, `previewImage`.
- **Renderer dependency** → Verify current `react-markdown`, `remark-gfm`, `@tailwindcss/typography`, safe `urlTransform`, `skipHtml`, Tailwind v4 registration, React 19 types. Context7 checked `react-markdown` + `remark-gfm`; no Context7 match for `rehype-highlight`, which is intentionally not required.
- **Assets** → Copied reports increase disk; cleanup tied to report deletion if implemented; original Markdown not modified; no secret scan guaranteed, so only copy `.md` inside project; generated content itself may contain secrets in rendered document (not logged).
- **Scope** → No editing/upload, no raw HTML, no external docs root, no automatic creation, no highlighting, no changing test semantics.

## Migration Plan

1. Add optional config keys; don't rewrite existing `profiles/<id>/config.json`; absent `docsPath`→autodetect `docs/` only for reading, absent `testReportEnabled`→false, absent `testReportPath`→conventional patterns when enabled.
2. Add API validation, router, frontend route, settings fields, viewer, types, styles, deps; additive endpoints; don't rename `/api/tests`, `/api/config`, `/api/reports`, report `id`, `summary`, `tests`, `reportId`, `summary.previewImage`, `evidenceEnv`, Socket event names.
3. Backup profiles; test on copied profile; `npm test`, `npm run build`, `npm run lint`, `npm run format:check`, API `npm test`; test empty profile, docs missing, testReport disabled/enabled, report without MD, symlinks, Windows, permissions.
4. Deploy API then UI or simultaneously; old UI works with extra JSON; new UI treats `markdownReport`, `docsPath`, `testReportEnabled`, `testReportPath`, `markdownReportPath`, `summary.*`, `markdownReportName`, `markdownReportSize`, `markdownReportMtime`, `markdownReportSource` absent.
5. Rollback remove route/sidebar/settings/viewer + API router/listeners and dependencies; don't delete `docs/`, generated `.md`, reports, `markdownReport` metadata, or profile config keys unless separately approved. No database migration.

## Open Questions

None blocking. The exact conventional default patterns and documented limits above are implementation-ready; Context7 verification of `@tailwindcss/typography` / `rehype-highlight` is deferred because highlighting isn't required, not because acceptance is undecided.

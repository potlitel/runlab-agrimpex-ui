import type {
  MarkdownReportAttachment,
  MarkdownSource,
  ReportDetail,
  ReportListItem,
  ReportSummary,
} from '@/types/contract'
import { api, reportsApi } from '@/lib/api'

type Candidate = Partial<MarkdownReportAttachment> & {
  markdownReport?: MarkdownReportAttachment | string | null
  markdownReportPath?: string | null
  markdownReportName?: string | null
  markdownReportSize?: number | null
  markdownReportMtime?: string | null
  markdownReportSource?: MarkdownSource | null
  assetPath?: string | null
  relativePath?: string | null
  filename?: string | null
  fileName?: string | null
  md?: string | null
  markdown?: string | null
  testReport?: string | null
  testReportPath?: string | null
  reportPath?: string | null
  reportMarkdown?: MarkdownReportAttachment | string | null
  reportMarkdownPath?: string | null
  reportMarkdownName?: string | null
  reportMarkdownSize?: number | null
  reportMarkdownMtime?: string | null
  reportMarkdownSource?: MarkdownSource | null
  summary?: ReportSummary | null
  detail?: Candidate | null
  report?: Candidate | ReportListItem | null
  listItem?: Candidate | null
  tests?: unknown
  attachments?: unknown
}

const UNSAFE_SCHEME = /^(?:javascript|data|vbscript|file|blob):/i

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

/** Devuelve una ruta de asset `.md` normalizada o `null` si no es segura. */
export function normalizeMarkdownAssetPath(value: unknown): string | null {
  if (typeof value !== 'string') return null
  let normalized = value.replace(/\\/g, '/').trim()
  if (!normalized) return null
  if (hasControlChars(normalized)) return null
  if (UNSAFE_SCHEME.test(normalized)) return null
  // Unidades Windows (C:/, C:\) fuera del árbol de assets.
  if (/^[a-zA-Z]:\//.test(normalized)) return null
  // Sólo rutas relativas: se descarta cualquier prefijo absoluto.
  normalized = normalized.replace(/^\/+/, '')
  const segments = normalized
    .split('/')
    .filter((segment) => segment && segment !== '.')
  if (!segments.length) return null
  if (segments.some((segment) => segment === '..')) return null
  if (!/\.md$/i.test(segments[segments.length - 1])) return null
  return segments.join('/')
}

function basename(value: string) {
  return value.replace(/\\/g, '/').split('/').filter(Boolean).pop() || value
}

function fromObject(source: Candidate): MarkdownReportAttachment | null {
  if (!source || typeof source !== 'object') return null

  const reportObj =
    typeof source.markdownReport === 'object' && source.markdownReport
      ? (source.markdownReport as MarkdownReportAttachment)
      : typeof source.reportMarkdown === 'object' && source.reportMarkdown
        ? (source.reportMarkdown as MarkdownReportAttachment)
        : null

  const summary = source.summary ?? null
  const summaryObj =
    summary &&
    typeof summary.markdownReport === 'object' &&
    summary.markdownReport
      ? (summary.markdownReport as MarkdownReportAttachment)
      : null

  const pathCandidates: unknown[] = [
    reportObj?.assetPath,
    reportObj?.path,
    typeof source.markdownReport === 'string' ? source.markdownReport : null,
    source.markdownReportPath,
    typeof source.reportMarkdown === 'string' ? source.reportMarkdown : null,
    source.reportMarkdownPath,
    summaryObj?.assetPath,
    summaryObj?.path,
    summary?.markdownReportPath,
    source.assetPath,
    source.path,
    source.relativePath,
    source.md,
    source.markdown,
    source.testReport,
    source.testReportPath,
    source.reportPath,
  ]

  let assetPath: string | null = null
  for (const candidate of pathCandidates) {
    assetPath = normalizeMarkdownAssetPath(candidate)
    if (assetPath) break
  }
  if (!assetPath) return null

  const name =
    reportObj?.name ||
    source.markdownReportName ||
    source.reportMarkdownName ||
    summaryObj?.name ||
    summary?.markdownReportName ||
    source.filename ||
    source.fileName ||
    basename(assetPath)

  return {
    ...(reportObj ?? {}),
    ...(summaryObj ?? {}),
    assetPath,
    path: assetPath,
    name,
    size:
      reportObj?.size ??
      source.markdownReportSize ??
      source.reportMarkdownSize ??
      summaryObj?.size ??
      summary?.markdownReportSize ??
      null,
    mtime:
      reportObj?.mtime ??
      source.markdownReportMtime ??
      source.reportMarkdownMtime ??
      summaryObj?.mtime ??
      summary?.markdownReportMtime ??
      null,
    source:
      reportObj?.source ??
      source.markdownReportSource ??
      source.reportMarkdownSource ??
      summaryObj?.source ??
      summary?.markdownReportSource ??
      null,
  }
}

/**
 * Normaliza el reporte Markdown de un reporte de la API.
 * Acepta el contrato canónico (`markdownReport`, `markdownReportPath`) y los
 * alias históricos; devuelve `null` cuando no hay un `.md` utilizable.
 */
export function getReportMarkdown(
  report?: Candidate | ReportListItem | ReportDetail | null
): MarkdownReportAttachment | null {
  if (!report || typeof report !== 'object') return null
  const source = report as Candidate

  const direct = fromObject(source)
  if (direct) return direct
  if (source.detail && typeof source.detail === 'object') {
    const nested = fromObject(source.detail)
    if (nested) return nested
  }
  if (source.report && typeof source.report === 'object') {
    const nested = fromObject(source.report as Candidate)
    if (nested) return nested
  }
  if (source.listItem && typeof source.listItem === 'object') {
    const nested = fromObject(source.listItem)
    if (nested) return nested
  }
  return null
}

/** URL del asset `.md` con el perfil activo inyectado por el interceptor de axios. */
export function reportMarkdownUrl(
  reportId: string | null | undefined,
  attachment?: MarkdownReportAttachment | string | null
): string | null {
  if (!reportId) return null
  const assetPath =
    typeof attachment === 'string'
      ? normalizeMarkdownAssetPath(attachment)
      : normalizeMarkdownAssetPath(attachment?.assetPath ?? attachment?.path)
  if (!assetPath) return null
  return reportsApi.assetUrl(reportId, assetPath)
}

export function reportMarkdownDownloadName(
  attachment?: MarkdownReportAttachment | null,
  fallback = 'reporte.md'
): string {
  const raw = String(
    attachment?.name || attachment?.originalName || attachment?.assetPath || ''
  )
  let base = basename(raw).replace(/\.\.+/g, '.').trim()
  base = base
    .replace(/[^A-Za-z0-9._ -]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  if (!base) base = fallback
  if (!/\.md$/i.test(base)) base = `${base}.md`
  return base
}

/** Descarga el `.md` como Blob respetando `X-Profile-Id`. */
export async function fetchReportMarkdown(
  reportId: string | null | undefined,
  attachment?: MarkdownReportAttachment | string | null
): Promise<string> {
  const url = reportMarkdownUrl(reportId, attachment)
  if (!url) throw new Error('El reporte no tiene un archivo Markdown asociado')
  const text = await api.get<string, string>(url, { responseType: 'text' })
  return typeof text === 'string' ? text : String(text ?? '')
}

/** Descarga el `.md` como archivo local con su nombre original saneado. */
export async function downloadReportMarkdown(
  reportId: string | null | undefined,
  attachment?: MarkdownReportAttachment | string | null
): Promise<void> {
  const url = reportMarkdownUrl(reportId, attachment)
  if (!url) throw new Error('El reporte no tiene un archivo Markdown asociado')
  const blob = await api.get<Blob, Blob>(url, { responseType: 'blob' })
  const objectUrl = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = reportMarkdownDownloadName(
      typeof attachment === 'string' ? { assetPath: attachment } : attachment
    )
    anchor.rel = 'noreferrer'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** Detecta caracteres de control sin usar una regex con clases problemáticas. */
function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function stripControlChars(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code > 0x1f && code !== 0x7f) out += value[i]
  }
  return out
}

/**
 * Sólo permite enlaces/imágenes `http`, `https`, `mailto` y rutas relativas.
 * Rechaza `javascript:`, `data:`, `vbscript:`, `file:` y caracteres de control.
 */
export function safeMarkdownUrlTransform(url: string): string {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  // Caracteres de control o espacios embebidos en el esquema: se descartan.
  if (hasControlChars(trimmed)) return ''
  if (trimmed.startsWith('//')) return ''
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed)
  if (schemeMatch) {
    try {
      const parsed = new URL(trimmed)
      if (!SAFE_PROTOCOLS.has(parsed.protocol.toLowerCase())) return ''
      return trimmed
    } catch {
      return ''
    }
  }
  return trimmed
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * Resuelve una imagen relativa contra la carpeta del documento abierto.
 * Devuelve la ruta POSIX resultante (sin `/` inicial) o `null` si la ruta
 * es absoluta, usa un esquema, es protocol-relative o `..` escapa de la raíz.
 */
export function resolveMarkdownImagePath(
  src: string,
  documentPath?: string | null
): string | null {
  if (typeof src !== 'string') return null
  const trimmed = src.trim()
  if (!trimmed || hasControlChars(trimmed)) return null
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    trimmed.startsWith('//')
  )
    return null
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null

  const stack: string[] = []
  const docPath = typeof documentPath === 'string' ? documentPath : ''
  const docSegments = docPath
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map(decodeSegment)
  // La carpeta del documento: todos los segmentos menos el nombre del archivo.
  for (const segment of docSegments.slice(0, -1)) {
    if (segment === '.') continue
    if (segment === '..') {
      if (!stack.length) return null
      stack.pop()
      continue
    }
    stack.push(segment)
  }

  for (const rawSegment of trimmed.replace(/\\/g, '/').split('/')) {
    const segment = decodeSegment(rawSegment)
    if (!segment || segment === '.') continue
    if (segment === '..') {
      if (!stack.length) return null
      stack.pop()
      continue
    }
    stack.push(segment)
  }

  return stack.length ? stack.join('/') : null
}

export function markdownDownloadName(
  name?: string,
  fallback = 'documento.md'
): string {
  const raw =
    String(name || '')
      .replace(/\\/g, '/')
      .split('/')
      .pop() || ''
  let base = stripControlChars(raw).replace(/\.\.+/g, '.').trim()
  base = base
    .replace(/[^A-Za-z0-9._ -]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  if (!base) base = fallback
  if (!/\.md$/i.test(base))
    base = `${base.replace(/\.+$/, '') || 'documento'}.md`
  return base
}

export function formatMarkdownBytes(bytes?: number | null): string {
  if (bytes == null || Number.isNaN(Number(bytes))) return '—'
  const value = Number(bytes)
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}

export function formatMarkdownDate(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export function triggerBlobDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/markdown; charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noreferrer'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    // Dar tiempo al navegador a iniciar la descarga antes de revocar.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

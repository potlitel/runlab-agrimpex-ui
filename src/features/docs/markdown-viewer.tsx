import {
  Children,
  isValidElement,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  BookOpen,
  Calendar,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  Folder,
  HardDrive,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { MermaidDiagram } from './markdown-mermaid'
import {
  formatMarkdownBytes,
  formatMarkdownDate,
  markdownDownloadName,
  safeMarkdownUrlTransform,
  triggerBlobDownload,
} from './markdown-utils'

function isExternalHref(href?: string) {
  return !!href && /^https?:/i.test(href)
}

const METADATA_ICONS: Record<string, typeof FileText> = {
  Nombre: FileText,
  Ruta: Folder,
  'Ruta de documentación': Folder,
  Tamaño: HardDrive,
  Modificado: Calendar,
  Origen: Info,
}

const SYNTAX_KEYWORDS = [
  'as',
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'is',
  'keyof',
  'let',
  'new',
  'null',
  'of',
  'package',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'satisfies',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'and',
  'or',
  'not',
  'def',
  'lambda',
  'pass',
  'none',
  'true',
  'false',
]

const SYNTAX_TOKEN_RE = new RegExp(
  [
    '\\/\\/[^\\n]*',
    '\\/\\*[\\s\\S]*?\\*\\/',
    '"(?:\\\\.|[^"\\\\])*"',
    "'(?:\\\\.|[^'\\\\])*'",
    '`(?:\\\\.|[^`\\\\])*`',
    `\\b(?:${SYNTAX_KEYWORDS.join('|')})\\b`,
    '\\b\\d+(?:\\.\\d+)?\\b',
  ].join('|'),
  'gi'
)

function syntaxTokenClass(token: string): string {
  if (token.startsWith('//') || token.startsWith('/*')) return 'hljs-comment'
  if (/^["'`]/.test(token)) return 'hljs-string'
  if (/^\d/.test(token)) return 'hljs-number'
  if (
    ['true', 'false', 'null', 'none', 'undefined'].includes(token.toLowerCase())
  )
    return 'hljs-literal'
  return 'hljs-keyword'
}

function highlightSyntax(source: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let key = 0
  SYNTAX_TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = SYNTAX_TOKEN_RE.exec(source))) {
    if (match.index > lastIndex)
      nodes.push(source.slice(lastIndex, match.index))
    const token = match[0]
    nodes.push(
      <span key={key++} className={syntaxTokenClass(token)}>
        {token}
      </span>
    )
    lastIndex = match.index + token.length
  }
  if (lastIndex < source.length) nodes.push(source.slice(lastIndex))
  return nodes
}

function childrenToText(children: ReactNode): string {
  if (children == null || typeof children === 'boolean') return ''
  if (typeof children === 'string' || typeof children === 'number')
    return String(children)
  if (Array.isArray(children)) return children.map(childrenToText).join('')
  return ''
}

export type ResolveMarkdownImageUrl = (
  src: string,
  context: { documentPath?: string }
) => string | undefined

type MarkdownComponentsOptions = {
  theme: 'light' | 'dark'
  documentPath?: string
  resolveImageUrl?: ResolveMarkdownImageUrl
}

function createMarkdownComponents(
  options: MarkdownComponentsOptions
): Components {
  return {
    h1: ({ children }) => <h1>{children}</h1>,
    h2: ({ children }) => <h2>{children}</h2>,
    h3: ({ children }) => <h3>{children}</h3>,
    h4: ({ children }) => <h4>{children}</h4>,
    h5: ({ children }) => <h5>{children}</h5>,
    h6: ({ children }) => <h6>{children}</h6>,
    p: ({ children }) => <p>{children}</p>,
    ul: ({ children }) => <ul>{children}</ul>,
    ol: ({ children }) => <ol>{children}</ol>,
    li: ({ children }) => <li>{children}</li>,
    blockquote: ({ children }) => <blockquote>{children}</blockquote>,
    table: ({ children }) => (
      <div className='markdown-table-scroll rounded-lg'>
        <table>{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead>{children}</thead>,
    tbody: ({ children }) => <tbody>{children}</tbody>,
    tr: ({ children }) => <tr>{children}</tr>,
    th: ({ children }) => <th>{children}</th>,
    td: ({ children }) => <td>{children}</td>,
    pre: ({ children }) => {
      // react-markdown pasa el elemento `code` aún sin renderizar: su
      // className anticipa si el bloque es Mermaid y no debe ir en un <pre>.
      const parts = Children.toArray(children)
      const only = parts.length === 1 ? parts[0] : null
      const className =
        only && isValidElement(only)
          ? (only.props as { className?: unknown }).className
          : undefined
      if (
        typeof className === 'string' &&
        className.match(/(?:^|\s)language-mermaid\b/)
      )
        return <>{children}</>
      return <pre>{children}</pre>
    },
    code: ({ className, children }) => {
      const source = childrenToText(children).replace(/\n$/, '')
      if (className?.match(/(?:^|\s)language-mermaid\b/))
        return (
          <div data-mermaid-diagram=''>
            <MermaidDiagram source={source} theme={options.theme} />
          </div>
        )
      const isHighlighted = !!className?.match(/(?:^|\s)language-/)
      return (
        <code className={className}>
          {isHighlighted ? highlightSyntax(source) : children}
        </code>
      )
    },
    a: ({ href, children }) => (
      <a
        href={href}
        {...(isExternalHref(href)
          ? { target: '_blank', rel: 'noreferrer noopener' }
          : {})}
      >
        {children}
      </a>
    ),
    img: ({ src, alt, title }) => {
      const rawSrc = typeof src === 'string' ? src : ''
      const resolvedSrc =
        options.resolveImageUrl?.(rawSrc, {
          documentPath: options.documentPath,
        }) ?? rawSrc
      return (
        <img
          src={resolvedSrc}
          alt={alt ?? ''}
          title={title}
          loading='lazy'
          decoding='async'
          className='h-auto max-w-full rounded-lg shadow-md'
        />
      )
    },
    hr: () => <hr />,
    strong: ({ children }) => <strong>{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    del: ({ children }) => <del>{children}</del>,
    input: ({ checked, ...props }) => (
      <input type='checkbox' checked={!!checked} readOnly disabled {...props} />
    ),
  }
}

export type MarkdownViewerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  content?: string
  name?: string
  title?: string
  relativePath?: string
  path?: string
  size?: number | null
  mtime?: string | null
  modifiedAt?: string | null
  source?: string
  origin?: string
  docsPath?: string
  loading?: boolean
  error?: string | null
  onRefresh?: () => void
  onRetry?: () => void
  downloadName?: string
  downloadUrl?: string
  downloadFn?: () => void | Promise<void>
  resolveImageUrl?: ResolveMarkdownImageUrl
  copyPath?: string
  metadata?: Record<string, string | number | null | undefined>
  actions?: ReactNode
  className?: string
  emptyMessage?: string
}

export function MarkdownViewer({
  open,
  onOpenChange,
  content,
  name,
  title,
  relativePath,
  path,
  size,
  mtime,
  modifiedAt,
  source,
  origin,
  docsPath,
  loading = false,
  error = null,
  onRefresh,
  onRetry,
  downloadName,
  downloadUrl,
  downloadFn,
  resolveImageUrl,
  copyPath,
  metadata,
  actions,
  className,
  emptyMessage = 'Este documento está vacío.',
}: MarkdownViewerProps) {
  const [downloading, setDownloading] = useState(false)
  const text = typeof content === 'string' ? content : ''
  const fileName = useMemo(
    () => markdownDownloadName(downloadName || name, 'documento.md'),
    [downloadName, name]
  )
  const resolvedTitle = title || name || 'Documento'
  const resolvedPath = relativePath || path || copyPath
  const { resolvedTheme } = useTheme()
  const markdownComponents = useMemo(
    () =>
      createMarkdownComponents({
        theme: resolvedTheme,
        documentPath: resolvedPath,
        resolveImageUrl,
      }),
    [resolvedTheme, resolvedPath, resolveImageUrl]
  )

  const metaEntries = useMemo(() => {
    const entries: Array<{ label: string; value: string }> = []
    if (name) entries.push({ label: 'Nombre', value: name })
    if (resolvedPath) entries.push({ label: 'Ruta', value: resolvedPath })
    entries.push({ label: 'Tamaño', value: formatMarkdownBytes(size) })
    entries.push({
      label: 'Modificado',
      value: formatMarkdownDate(mtime ?? modifiedAt),
    })
    if (source || origin)
      entries.push({ label: 'Origen', value: source || origin || '—' })
    if (docsPath)
      entries.push({ label: 'Ruta de documentación', value: docsPath })
    if (metadata) {
      for (const [label, value] of Object.entries(metadata)) {
        entries.push({
          label,
          value: value == null || value === '' ? '—' : String(value),
        })
      }
    }
    return entries
  }, [
    name,
    resolvedPath,
    size,
    mtime,
    modifiedAt,
    source,
    origin,
    docsPath,
    metadata,
  ])

  const handleCopy = useCallback(async () => {
    if (!text) {
      toast.error('No hay contenido para copiar')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Documento copiado')
    } catch {
      toast.error('No se pudo copiar el documento')
    }
  }, [text])

  const handleCopyPath = useCallback(async () => {
    if (!resolvedPath) return
    try {
      await navigator.clipboard.writeText(resolvedPath)
      toast.success('Ruta copiada')
    } catch {
      toast.error('No se pudo copiar la ruta')
    }
  }, [resolvedPath])

  const handleDownload = useCallback(async () => {
    if (downloadFn) {
      setDownloading(true)
      try {
        await downloadFn()
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : 'No se pudo descargar el documento'
        )
      } finally {
        setDownloading(false)
      }
      return
    }
    if (downloadUrl) {
      const anchor = document.createElement('a')
      anchor.href = downloadUrl
      anchor.download = fileName
      anchor.rel = 'noreferrer'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      return
    }
    if (!text) {
      toast.error('No hay contenido para descargar')
      return
    }
    triggerBlobDownload(text, fileName)
  }, [downloadFn, downloadUrl, fileName, text])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'flex h-[90svh] max-h-[90svh] w-[90vw] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl',
          className
        )}
        showCloseButton={false}
      >
        <DialogHeader className='shrink-0 gap-1 border-b px-6 py-4 pe-6 text-start'>
          <DialogTitle className='flex min-w-0 items-center gap-2 text-base font-semibold'>
            <BookOpen className='size-4 shrink-0 text-primary' />
            <span className='truncate' title={resolvedTitle}>
              {resolvedTitle}
            </span>
          </DialogTitle>
          <DialogDescription className='truncate text-xs text-muted-foreground'>
            {resolvedPath || 'Documento Markdown'}
          </DialogDescription>
        </DialogHeader>

        <div className='flex shrink-0 flex-wrap items-center gap-2 border-b px-6 py-3'>
          <Button
            variant='outline'
            size='sm'
            onClick={() => void handleCopy()}
            disabled={loading || !text}
          >
            <ClipboardCopy className='size-4' /> Copiar
          </Button>
          {resolvedPath && (
            <Button
              variant='outline'
              size='sm'
              onClick={() => void handleCopyPath()}
            >
              <FileText className='size-4' /> Copiar ruta
            </Button>
          )}
          <Button
            variant='outline'
            size='sm'
            onClick={() => void handleDownload()}
            disabled={downloading || (loading && !downloadUrl && !downloadFn)}
          >
            {downloading ? (
              <Loader2 className='size-4 animate-spin' />
            ) : (
              <Download className='size-4' />
            )}
            Descargar
          </Button>
          {onRefresh && (
            <Button
              variant='outline'
              size='sm'
              onClick={onRefresh}
              disabled={loading}
            >
              <RefreshCw className={cn('size-4', loading && 'animate-spin')} />{' '}
              Recargar
            </Button>
          )}
          {downloadUrl && (
            <Button variant='ghost' size='sm' asChild>
              <a href={downloadUrl} target='_blank' rel='noreferrer noopener'>
                <ExternalLink className='size-4' /> Abrir
              </a>
            </Button>
          )}
          {actions}
          <DialogClose asChild>
            <Button variant='outline' size='sm' className='ms-auto'>
              <X className='size-4' /> Cerrar
            </Button>
          </DialogClose>
        </div>

        {metaEntries.length > 0 && (
          <>
            <div className='grid grid-cols-2 gap-x-6 gap-y-2 px-6 py-3 text-xs sm:grid-cols-3'>
              {metaEntries.map((entry) => {
                const MetadataIcon = METADATA_ICONS[entry.label] ?? Info
                return (
                  <div key={entry.label} className='min-w-0'>
                    <div className='flex items-center gap-1.5 text-[0.7rem] tracking-wide text-muted-foreground uppercase'>
                      <MetadataIcon className='size-3.5 shrink-0' />
                      <span>{entry.label}</span>
                    </div>
                    <div
                      className='truncate font-medium text-foreground/90'
                      title={entry.value}
                    >
                      {entry.value || '—'}
                    </div>
                  </div>
                )
              })}
            </div>
            <Separator />
          </>
        )}

        <div className='markdown-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain'>
          <div className='px-6 py-5'>
            {loading ? (
              <div className='flex items-center gap-2 py-10 text-sm text-muted-foreground'>
                <Loader2 className='size-4 animate-spin' /> Cargando documento…
              </div>
            ) : error ? (
              <div className='space-y-3 rounded-md border border-destructive/30 bg-destructive/5 p-4'>
                <p className='text-sm text-destructive'>{error}</p>
                {(onRetry || onRefresh) && (
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={onRetry ?? onRefresh}
                  >
                    <RotateCcw className='size-4' /> Reintentar
                  </Button>
                )}
              </div>
            ) : !text.trim() ? (
              <p className='py-10 text-sm text-muted-foreground'>
                {emptyMessage}
              </p>
            ) : (
              <div className='markdown-viewer break-words'>
                <div className='prose max-w-none prose-slate dark:prose-invert prose-headings:scroll-mt-20 prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-primary prose-h1:text-2xl prose-h2:text-xl prose-h3:text-lg prose-p:leading-7 prose-a:text-primary prose-a:no-underline prose-blockquote:border-primary prose-blockquote:text-muted-foreground prose-code:before:content-none prose-code:after:content-none prose-pre:rounded-xl prose-pre:border prose-pre:border-slate-800 prose-pre:bg-slate-950 prose-pre:text-slate-50 prose-pre:shadow-inner prose-li:leading-7'>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    skipHtml
                    urlTransform={safeMarkdownUrlTransform}
                    components={markdownComponents}
                  >
                    {text}
                  </ReactMarkdown>
                </div>
              </div>
            )}
          </div>
        </div>

        {(source || origin) && (
          <div className='flex shrink-0 items-center gap-2 border-t px-6 py-2 text-xs text-muted-foreground'>
            <Badge variant='outline'>{source || origin}</Badge>
            {content != null && <span>{formatMarkdownBytes(text.length)}</span>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

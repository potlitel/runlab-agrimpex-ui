import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type {
  DocsContentResponse,
  MarkdownFile,
  MarkdownScanResult,
} from '@/types/contract'
import {
  BookOpen,
  FileText,
  FolderOpen,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
} from 'lucide-react'
import { useProfileStore } from '@/stores/profileStore'
import { docsApi, testsApi } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Header } from '@/components/layout/header'
import { HeaderTools } from '@/components/layout/header-tools'
import { Main } from '@/components/layout/main'
import { ProfileHeaderBadge } from '@/components/profile-header-badge'
import {
  formatMarkdownBytes,
  formatMarkdownDate,
  resolveMarkdownImagePath,
} from './markdown-utils'
import { MarkdownViewer } from './markdown-viewer'

function messageOf(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

type DocsStatusCopy = {
  title: string
  description: string
  action?: 'settings' | 'docs'
}

const STATUS_COPY: Record<string, DocsStatusCopy> = {
  'project-not-configured': {
    title: 'Proyecto sin configurar',
    description:
      'Configura la ruta del proyecto en Ajustes para descubrir su documentación.',
    action: 'settings',
  },
  'project-missing': {
    title: 'No se encuentra el proyecto',
    description:
      'La ruta del proyecto configurada no existe o no es accesible.',
    action: 'settings',
  },
  'docs-root-missing': {
    title: 'No existe la carpeta de documentación',
    description:
      'Crea una carpeta docs/ en el proyecto o indica otra ruta en Ajustes.',
    action: 'settings',
  },
  'docs-root-not-directory': {
    title: 'La ruta de documentación no es una carpeta',
    description: 'Indica una carpeta que contenga documentos .md.',
    action: 'settings',
  },
  'docs-root-unreadable': {
    title: 'No se puede leer la documentación',
    description: 'Revisa los permisos de la carpeta de documentación.',
    action: 'settings',
  },
  'docs-root-outside-project': {
    title: 'Ruta de documentación fuera del proyecto',
    description:
      'La ruta de documentación debe quedar dentro de la carpeta del proyecto.',
    action: 'settings',
  },
  'invalid-path': {
    title: 'Ruta no válida',
    description: 'La ruta de documentación contiene segmentos no permitidos.',
    action: 'settings',
  },
  'scan-error': {
    title: 'No se pudo escanear la documentación',
    description: 'Vuelve a intentarlo o revisa la configuración del proyecto.',
  },
}

function statusCopy(result?: MarkdownScanResult | null): DocsStatusCopy | null {
  const status = result?.error || result?.status
  if (!status || status === 'ok') return null
  return (
    STATUS_COPY[status] ?? {
      title: 'No se pudo cargar la documentación',
      description: result?.message || 'Ocurrió un error inesperado.',
    }
  )
}

function matchesFilter(file: MarkdownFile, query: string) {
  if (!query) return true
  const haystack =
    `${file.name} ${file.relativePath} ${file.path}`.toLowerCase()
  return haystack.includes(query)
}

export function DocsPage() {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const activeProfile = useProfileStore((s) =>
    s.profiles.find((profile) => profile.id === activeProfileId)
  )

  return (
    <DocsPageView
      key={activeProfileId ?? 'none'}
      profileId={activeProfileId}
      profileName={activeProfile?.name}
    />
  )
}

export function DocsPageView({
  profileId,
  profileName,
}: {
  profileId?: string | null
  profileName?: string
}) {
  const [search, setSearch] = useState('')
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [viewerOpen, setViewerOpen] = useState(false)

  const docsQuery = useQuery({
    queryKey: ['docs', profileId ?? 'none'],
    queryFn: () => docsApi.list(),
    retry: false,
  })

  const selected = useMemo(
    () =>
      (docsQuery.data?.files ?? []).find(
        (file) => file.relativePath === selectedPath
      ) ?? null,
    [docsQuery.data, selectedPath]
  )

  const contentQuery = useQuery({
    queryKey: [
      'docs',
      'content',
      profileId ?? 'none',
      selectedPath,
      selected?.mtime,
      selected?.size,
    ],
    queryFn: () => docsApi.getContent(selectedPath as string),
    enabled: !!selectedPath,
    retry: false,
  })

  // El componente se remonta por perfil (`key` en DocsPage), por lo que el
  // estado del visor y el filtro se reinician sin efectos adicionales.

  const files = docsQuery.data?.files ?? []
  const query = search.trim().toLowerCase()
  const filtered = files.filter((file) => matchesFilter(file, query))
  const copy = statusCopy(docsQuery.data)
  const empty =
    !docsQuery.isPending && !docsQuery.error && !copy && files.length === 0
  const noResults =
    !docsQuery.isPending &&
    !docsQuery.error &&
    !copy &&
    files.length > 0 &&
    filtered.length === 0
  const docsPath = docsQuery.data?.docsPath || ''
  const source = docsQuery.data?.source || 'autodetected'

  const openDoc = (file: MarkdownFile) => {
    setSelectedPath(file.relativePath)
    setViewerOpen(true)
  }

  const refresh = () => {
    void docsQuery.refetch()
    if (selectedPath) void contentQuery.refetch()
  }

  const content: DocsContentResponse | undefined = contentQuery.data
  const viewerContent =
    content && content.relativePath === selectedPath
      ? content.content
      : undefined
  const viewerError =
    contentQuery.error && selectedPath
      ? messageOf(contentQuery.error, 'No se pudo cargar el documento')
      : null

  return (
    <>
      <Header fixed>
        <div className='flex flex-1 items-center justify-between gap-3'>
          <div className='flex items-center gap-2'>
            <BookOpen className='size-5 text-muted-foreground' />
            <div>
              <h1 className='text-xl font-semibold tracking-tight'>
                Documentación
              </h1>
              <p className='text-sm text-muted-foreground'>
                Documentos Markdown del proyecto activo
              </p>
            </div>
          </div>
          <div className='ms-auto flex items-center gap-2'>
            <ProfileHeaderBadge profileName={profileName} />
            <Button
              size='icon'
              variant='outline'
              onClick={refresh}
              disabled={docsQuery.isFetching}
              aria-label='Actualizar documentación'
            >
              <RefreshCw
                className={
                  docsQuery.isFetching ? 'size-4 animate-spin' : 'size-4'
                }
              />
            </Button>
            <Button size='sm' variant='outline' asChild>
              <Link to='/settings'>
                <SettingsIcon className='size-4' /> Ajustes
              </Link>
            </Button>
            <HeaderTools />
          </div>
        </div>
      </Header>

      <Main className='pb-8'>
        <div className='space-y-4 pb-8'>
          <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
            <div className='flex items-center gap-2 text-sm text-muted-foreground'>
              <FolderOpen className='size-4' />
              <span
                className='truncate'
                title={docsQuery.data?.rootRelative || docsPath}
              >
                {docsPath || 'docs/'}
              </span>
              <Badge variant='outline'>{source}</Badge>
              <Badge variant='secondary' className='tabular-nums'>
                {files.length}
              </Badge>
            </div>
            <div className='relative w-full sm:max-w-xs'>
              <Search className='pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder='Filtrar documentos…'
                className='ps-8'
                aria-label='Filtrar documentos'
              />
            </div>
          </div>

          {docsQuery.isPending ? (
            <Card>
              <CardContent className='space-y-2 p-6'>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className='h-12 animate-pulse rounded-lg bg-muted'
                  />
                ))}
              </CardContent>
            </Card>
          ) : docsQuery.error ? (
            <DocsNotice
              title='No se pudo cargar la documentación'
              description={messageOf(
                docsQuery.error,
                'Revisa la conexión con la API.'
              )}
              onRetry={() => void docsQuery.refetch()}
            />
          ) : copy ? (
            <DocsNotice
              title={copy.title}
              description={copy.description}
              onRetry={() => void docsQuery.refetch()}
              action={
                copy.action === 'settings' ? (
                  <Button size='sm' variant='outline' asChild>
                    <Link to='/settings'>Ir a Ajustes</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : empty ? (
            <DocsNotice
              title='No hay documentos Markdown'
              description='Crea archivos .md dentro de docs/ o cambia la ruta de documentación en Ajustes.'
              action={
                <Button size='sm' variant='outline' asChild>
                  <Link to='/settings'>Configurar documentación</Link>
                </Button>
              }
            />
          ) : noResults ? (
            <DocsNotice
              title='Sin resultados'
              description={`Ningún documento coincide con “${search.trim()}”.`}
              action={
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => setSearch('')}
                >
                  Limpiar filtro
                </Button>
              }
            />
          ) : (
            <Card className='h-auto w-full flex-1 flex-col'>
              <CardContent className='p-4 pb-8'>
                <div className='h-auto w-full flex-1 pb-8'>
                  <ul className='grid gap-3 p-1 pb-8 sm:grid-cols-2 xl:grid-cols-3'>
                    {filtered.map((file) => (
                      <li key={file.relativePath} className='min-w-0'>
                        <button
                          type='button'
                          onClick={() => openDoc(file)}
                          className='group flex h-full min-h-36 w-full min-w-0 flex-col rounded-xl border border-border bg-card p-4 text-start shadow-sm transition-all hover:border-primary hover:bg-muted/30 hover:shadow-md focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
                          title={file.relativePath}
                        >
                          <div className='flex w-full min-w-0 items-start gap-3'>
                            <span className='rounded-lg border bg-muted p-2 text-primary transition-colors group-hover:border-primary/50 group-hover:bg-primary/10'>
                              <FileText className='size-4 shrink-0' />
                            </span>
                            <div className='min-w-0 flex-1'>
                              <div
                                className='line-clamp-2 text-sm font-semibold text-foreground'
                                title={file.name}
                              >
                                {file.name}
                              </div>
                              <div className='mt-1 truncate font-mono text-xs text-muted-foreground'>
                                {file.relativePath}
                              </div>
                            </div>
                            <Badge
                              variant='outline'
                              className='shrink-0 text-[0.7rem]'
                            >
                              Abrir
                            </Badge>
                          </div>
                          <div className='mt-4 flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
                            <span className='tabular-nums'>
                              {formatMarkdownBytes(file.size)}
                            </span>
                            <span className='tabular-nums'>
                              {formatMarkdownDate(file.mtime)}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          {docsQuery.data?.warnings && docsQuery.data.warnings.length > 0 && (
            <p className='text-xs text-muted-foreground'>
              {docsQuery.data.warnings.length} advertencia(s) al escanear la
              documentación.
            </p>
          )}
        </div>
      </Main>

      <MarkdownViewer
        open={viewerOpen}
        onOpenChange={(open) => {
          setViewerOpen(open)
          if (!open) setSelectedPath(null)
        }}
        content={viewerContent}
        name={content?.name ?? selected?.name}
        title={content?.name ?? selected?.name}
        relativePath={content?.relativePath ?? selected?.relativePath}
        size={content?.size ?? selected?.size}
        mtime={content?.mtime ?? selected?.mtime}
        source={content?.source ?? source}
        origin={content?.origin}
        docsPath={content?.docsPath ?? docsPath}
        resolveImageUrl={(src, { documentPath }) => {
          const effectivePath = [
            content?.rootRelative ?? docsPath,
            documentPath,
          ]
            .filter(Boolean)
            .join('/')
          const resolved = resolveMarkdownImagePath(src, effectivePath)
          return resolved ? testsApi.assetUrl(resolved) : undefined
        }}
        loading={contentQuery.isPending || contentQuery.isFetching}
        error={viewerError}
        onRefresh={() => void contentQuery.refetch()}
        onRetry={() => void contentQuery.refetch()}
      />
    </>
  )
}

function DocsNotice({
  title,
  description,
  action,
  onRetry,
}: {
  title: string
  description: string
  action?: React.ReactNode
  onRetry?: () => void
}) {
  return (
    <Card>
      <CardContent className='flex flex-col items-start gap-3 p-6'>
        <div>
          <p className='font-medium'>{title}</p>
          <p className='mt-1 text-sm text-muted-foreground'>{description}</p>
        </div>
        <div className='flex flex-wrap gap-2'>
          {onRetry && (
            <Button size='sm' variant='outline' onClick={onRetry}>
              <RefreshCw className='size-4' /> Reintentar
            </Button>
          )}
          {action}
        </div>
      </CardContent>
    </Card>
  )
}

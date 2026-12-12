import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { TestTree } from '@/types/contract'
import {
  ChevronRight,
  Eye,
  FileCode2,
  FolderOpen,
  Info,
  Layers,
  LoaderCircle,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import { fadeIn, popIn } from '@/lib/motion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { AnimatedNumber } from '@/components/motion/animated-number'
import { TestFileDialog } from './test-file-dialog'

const INITIAL_VISIBLE = 150
const VISIBLE_STEP = 150

type FileGroup = readonly [file: string, ids: string[]]

function takeFiles(files: FileGroup[], limit: number): FileGroup[] {
  const result: FileGroup[] = []
  let count = 0
  for (const [file, ids] of files) {
    if (count >= limit) break
    result.push([file, ids])
    count += ids.length
  }
  return result
}

type TestExplorerProps = {
  tree?: TestTree
  loading: boolean
  error: string | null
  selected: string[]
  onToggleTest: (id: string) => void
  onToggleFile: (ids: string[], checked: boolean) => void
  onClear: () => void
  onRefresh: () => void
  projectConfigured?: boolean
  collecting?: boolean
  projectFilter?: string
  onProjectFilterChange?: (value: string) => void
  /** Ejecutar solo ese test con la configuración vigente; ausente = sin acción Play. */
  onRunTest?: (id: string) => void
  running?: boolean
}

export function TestExplorer({
  tree,
  loading,
  error,
  selected,
  onToggleTest,
  onToggleFile,
  onClear,
  onRefresh,
  projectConfigured = true,
  collecting = false,
  projectFilter: controlledProjectFilter,
  onProjectFilterChange,
  onRunTest,
  running = false,
}: TestExplorerProps) {
  const [query, setQuery] = useState('')
  const [fileToView, setFileToView] = useState<string | null>(null)
  const [internalProjectFilter, setInternalProjectFilter] = useState<string>('all')
  const projectFilter = controlledProjectFilter ?? internalProjectFilter
  const setProjectFilter = (value: string) => {
    if (controlledProjectFilter === undefined) setInternalProjectFilter(value)
    onProjectFilterChange?.(value)
  }

  const projectOptions = (() => {
    const fromTree = Array.isArray(tree?.projects) ? tree.projects : []
    if (fromTree.length > 0) return fromTree
    const fromMap = new Set<string>()
    for (const projects of Object.values(tree?.testProjects ?? {})) {
      for (const name of projects ?? []) {
        if (name) fromMap.add(name)
      }
    }
    return Array.from(fromMap)
  })()

  const files = useMemo(() => {
    const entries = Object.entries(tree?.files ?? {})
    const needle = query.trim().toLowerCase()
    return entries
      .map(
        ([file, ids]) =>
          [
            file,
            ids.filter((id) => {
              if (projectFilter !== 'all') {
                const hasProjectMap =
                  !!tree?.testProjects && Object.keys(tree.testProjects).length > 0
                if (hasProjectMap) {
                  const projects = tree.testProjects?.[id] ?? []
                  if (!projects.includes(projectFilter)) return false
                }
              }
              if (!needle) return true
              return (
                id.toLowerCase().includes(needle) ||
                file.toLowerCase().includes(needle) ||
                (tree?.descriptions?.[id] ?? '').toLowerCase().includes(needle)
              )
            }),
          ] as const
      )
      .filter(([, ids]) => ids.length > 0)
  }, [tree, query, projectFilter])

  const visibleCount = files.reduce((total, [, ids]) => total + ids.length, 0)
  const selectedSet = useMemo(() => new Set(selected), [selected])

  return (
    <Card className='flex h-[min(720px,120dvh)] min-h-0 flex-col overflow-hidden xl:h-full'>
      <CardHeader className='shrink-0 gap-3 border-b pb-4'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
          <div className='min-w-0'>
            <CardTitle className='flex flex-wrap items-center gap-2'>
              Catálogo de tests
              <Badge variant='secondary'>
                <AnimatedNumber value={tree?.total ?? 0} />
              </Badge>
              {tree?.projects?.length ? (
                <Badge variant='outline'>{tree.projects.length} projects</Badge>
              ) : null}
            </CardTitle>
            <p className='mt-1 text-sm text-muted-foreground'>
              Selecciona specs para ejecutar o abre cualquier archivo del
              proyecto en el visor.
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              size='sm'
              variant='outline'
              onClick={() => {
                const filesFromSelection = Array.from(
                  new Set(
                    selected.map((id) => id.split('::')[0]).filter(Boolean)
                  )
                )
                setFileToView(
                  filesFromSelection.length === 1 ? filesFromSelection[0] : ''
                )
              }}
              title='Visualizar cualquier archivo del proyecto indicando su ruta relativa al projectPath (si hay un único archivo seleccionado, se abre automáticamente)'
            >
              <FolderOpen className='size-4' />
              Ver archivo
            </Button>
            <Button
              size='sm'
              variant='outline'
              data-tour-step='catalog-refresh'
              onClick={onRefresh}
              disabled={loading}
              title='Refrescar catálogo desde el projectPath configurado (recolección Playwright)'
            >
              <RefreshCw
                className={loading ? 'size-4 animate-spin' : 'size-4'}
              />
              {loading ? 'Actualizando' : 'Actualizar'}
            </Button>
          </div>
        </div>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <div className='relative min-w-0 flex-1'>
            <Search className='absolute start-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Buscar test, archivo o descripción…'
              className='h-8 ps-8'
            />
          </div>
          {projectOptions.length > 0 ? (
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger
                className='h-8 w-full sm:w-[220px]'
                aria-label='Filtrar por proyecto Playwright'
              >
                <SelectValue placeholder='Todos los proyectos' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>Todos los proyectos</SelectItem>
                {projectOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        {projectFilter !== 'all' &&
        (!tree?.testProjects || Object.keys(tree.testProjects).length === 0) ? (
          <p className='text-xs text-amber-600 dark:text-amber-400'>
            El catálogo actual no incluye mapeo test↔proyecto. Pulsa «Actualizar» para
            recolectarlo y habilitar el filtro por proyecto.
          </p>
        ) : null}
        <div className='flex items-start gap-2 rounded-md border border-sky-500/20 bg-sky-500/5 p-2.5 text-xs text-muted-foreground'>
          <Info className='mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400' />
          <p>
            <span className='font-medium text-foreground'>Recomendación:</span>{' '}
            usa <span className='font-medium'>Actualizar</span> para refrescar
            el catálogo y sincronizarlo con el{' '}
            <span className='font-mono'>projectPath</span> configurado,
            especialmente tras cambios de proyecto/configuración o reinicios del
            proceso de la API. Esto evita ver specs desfasados y errores al
            abrir archivos.
          </p>
        </div>
        <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
          <span>
            {selected.length > 0 ? (
              <m.span
                key={selected.length}
                variants={popIn}
                initial='hidden'
                animate='show'
                className='inline-flex'
              >
                <AnimatedNumber value={selected.length} /> seleccionados
              </m.span>
            ) : (
              'Sin selección'
            )}
            {visibleCount > 0 || query.trim()
              ? ` · ${visibleCount} visibles`
              : ''}
          </span>
          {selected.length > 0 && (
            <Button
              size='sm'
              variant='ghost'
              className='h-7 px-2 text-xs'
              onClick={onClear}
            >
              Limpiar selección
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className='flex min-h-0 flex-1 flex-col p-0'>
        <AnimatePresence mode='wait' initial={false}>
          {error ? (
            <m.div
              key='error'
              variants={fadeIn}
              initial='hidden'
              animate='show'
              exit='exit'
              className='min-h-0 flex-1 space-y-2 overflow-y-auto p-6 text-sm'
            >
              <p className='font-medium text-destructive'>
                No se pudo cargar el catálogo
              </p>
              <p className='text-muted-foreground'>{error}</p>
              {!projectConfigured && (
                <p className='text-muted-foreground'>
                  Configura la ruta del proyecto y el comando Playwright en
                  Ajustes para descubrir y ejecutar tests.
                </p>
              )}
            </m.div>
          ) : files.length === 0 ? (
            loading ? (
              <m.div
                key='loading'
                variants={fadeIn}
                initial='hidden'
                animate='show'
                exit='exit'
                className='min-h-0 flex-1 overflow-y-auto'
              >
                <CatalogLoading
                  collecting={collecting}
                  project={
                    tree?.projects?.length === 1 ? tree.projects[0] : null
                  }
                />
              </m.div>
            ) : (
              <m.div
                key='empty'
                variants={fadeIn}
                initial='hidden'
                animate='show'
                exit='exit'
                className='min-h-0 flex-1 space-y-3 overflow-y-auto p-6 text-sm text-muted-foreground'
              >
                <p>No hay tests para mostrar con el estado actual.</p>
                <ul className='list-disc space-y-1 ps-5'>
                  <li>
                    Actualiza el catálogo para recolectar specs desde el
                    proyecto configurado.
                  </li>
                  <li>
                    Usa «Abrir archivo» para inspeccionar archivos del proyecto
                    aunque el catálogo esté vacío.
                  </li>
                  <li>
                    Verifica la configuración del proyecto y del comando
                    Playwright en Ajustes.
                  </li>
                </ul>
              </m.div>
            )
          ) : (
            <m.div
              key='content'
              variants={fadeIn}
              initial='hidden'
              animate='show'
              exit='exit'
              className='relative flex min-h-0 flex-1 flex-col'
            >
              {loading ? (
                <div
                  className='catalog-progress relative z-10 h-0.5 shrink-0 rounded-full bg-muted'
                  aria-hidden='true'
                />
              ) : null}
              <CatalogList
                key={`${query}|${projectFilter}|${visibleCount}|${tree?.total ?? 0}`}
                files={files}
                total={visibleCount}
                descriptions={tree?.descriptions}
                testProjects={tree?.testProjects}
                selectedSet={selectedSet}
                onToggleTest={onToggleTest}
                onToggleFile={onToggleFile}
                onViewFile={setFileToView}
                onRunTest={onRunTest}
                running={running}
              />
              {visibleCount > 0 && (
                <p className='absolute inset-x-0 bottom-0 flex h-9 items-center border-t bg-background px-4 text-xs text-muted-foreground'>
                  {visibleCount} tests visibles ·{' '}
                  {Object.keys(tree?.files ?? {}).length} archivos
                  {collecting ? ' · Actualizando…' : ''}
                </p>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </CardContent>
      <TestFileDialog
        file={fileToView}
        onOpenChange={(open) => {
          if (!open) setFileToView(null)
        }}
      />
    </Card>
  )
}

function CatalogLoading({
  collecting,
  project,
}: {
  collecting: boolean
  project?: string | null
}) {
  return (
    <div role='status' aria-live='polite' className='space-y-3 p-6'>
      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
        <LoaderCircle className='size-4 animate-spin' aria-hidden='true' />
        <span>
          {collecting
            ? 'Recolectando specs del proyecto…'
            : 'Cargando catálogo de tests…'}
        </span>
      </div>
      <p className='text-xs text-muted-foreground'>
        {project ? `Proyecto resuelto: ${project}. ` : 'Resolviendo proyecto… '}
        Leyendo archivos y descripciones. En proyectos grandes puede tardar unos
        segundos; el resto de la interfaz sigue disponible.
        {project ? ' La corrida se limitará a este proyecto.' : ''}
      </p>
      <div
        className='catalog-progress h-1 overflow-hidden rounded-full bg-muted'
        aria-hidden='true'
      />
      <div className='space-y-2 pt-1' aria-hidden='true'>
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className='catalog-skeleton h-10 rounded-md border bg-muted/40'
            style={{ '--row-index': index } as React.CSSProperties}
          />
        ))}
      </div>
    </div>
  )
}

type CatalogListProps = {
  files: FileGroup[]
  total: number
  descriptions?: Record<string, string>
  testProjects?: Record<string, string[]>
  selectedSet: Set<string>
  onToggleTest: (id: string) => void
  onToggleFile: (ids: string[], checked: boolean) => void
  onViewFile: (file: string) => void
  onRunTest?: (id: string) => void
  running?: boolean
}

const hoverActionsClass =
  'flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100'

/**
 * Renderiza el catálogo por lotes: el primer lote aparece de inmediato y los
 * siguientes se montan en una transición de baja prioridad al hacer scroll.
 */
function CatalogList({
  files,
  total,
  descriptions,
  testProjects,
  selectedSet,
  onToggleTest,
  onToggleFile,
  onViewFile,
  onRunTest,
  running = false,
}: CatalogListProps) {
  const [limit, setLimit] = useState(INITIAL_VISIBLE)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const visibleFiles = useMemo(() => takeFiles(files, limit), [files, limit])
  const renderedCount = visibleFiles.reduce(
    (count, [, ids]) => count + ids.length,
    0
  )
  const hasMore = total > renderedCount

  const loadMore = useCallback(() => {
    if (!hasMore) return
    startTransition(() => setLimit((current) => current + VISIBLE_STEP))
  }, [hasMore])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore()
      },
      {
        root: sentinel.closest<HTMLElement>(
          '[data-slot="scroll-area-viewport"]'
        ),
        rootMargin: '200px',
      }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, loadMore])

  return (
    <ScrollArea className='absolute! inset-0 bg-muted/30 pb-9 [&>[data-slot=scroll-area-viewport]>div]:block!'>
      <div className='space-y-3 p-4'>
        {visibleFiles.map(([file, ids]) => {
          const allSelected = ids.every((id) => selectedSet.has(id))
          const someSelected =
            !allSelected && ids.some((id) => selectedSet.has(id))
          return (
            <div key={file} className='rounded-lg border bg-card'>
              <div className='group sticky top-0 z-10 flex items-center gap-2 border-b bg-muted/95 px-3 py-2 backdrop-blur-sm'>
                <Checkbox
                  checked={
                    allSelected ? true : someSelected ? 'indeterminate' : false
                  }
                  onCheckedChange={(checked) =>
                    onToggleFile(ids, checked === true)
                  }
                  aria-label={`Seleccionar archivo ${file}`}
                />
                <FileCode2 className='size-4 text-muted-foreground' />
                <div className='min-w-0 flex-1'>
                  <span
                    className='block truncate font-mono text-xs'
                    title={file}
                  >
                    {file}
                  </span>
                </div>
                <span className='text-xs text-muted-foreground'>
                  {ids.length}
                </span>
                <span className={hoverActionsClass}>
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    className='h-7 gap-1 px-2 text-xs'
                    onClick={() => onViewFile(file)}
                    aria-label={`Ver contenido de ${file}`}
                    title={`Ver contenido de ${file}`}
                  >
                    <Eye className='size-3.5' />
                    Ver
                  </Button>
                </span>
              </div>
              <div className='ml-4 divide-y border-l border-border/50 pl-2'>
                {ids.map((id, index) => {
                  const description = descriptions?.[id]?.trim()
                  const testName = id.split('::').slice(1).join(' › ') || id
                  const projectsForTest = testProjects?.[id] ?? []
                  return (
                    <div
                      key={id}
                      className='test-row group flex items-start gap-2 px-3 py-1.5 hover:bg-muted/30'
                      style={
                        {
                          '--row-index': Math.min(index, 24),
                        } as React.CSSProperties
                      }
                    >
                      <label className='flex min-w-0 flex-1 cursor-pointer items-start gap-2'>
                        <Checkbox
                          checked={selectedSet.has(id)}
                          onCheckedChange={() => onToggleTest(id)}
                          aria-label={`Seleccionar ${id}`}
                        />
                        <ChevronRight className='mt-0.5 size-3 shrink-0 text-muted-foreground' />
                        <span className='min-w-0 flex-1'>
                          <span className='flex flex-wrap items-center gap-1.5'>
                            <span
                              className='block min-w-0 truncate font-mono text-xs text-muted-foreground'
                              title={id}
                            >
                              {testName}
                            </span>
                            {projectsForTest.map((projectName) => (
                              <Badge
                                key={projectName}
                                variant='outline'
                                className='h-5 px-1.5 text-[10px] font-normal'
                              >
                                {projectName}
                              </Badge>
                            ))}
                          </span>
                          {description ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  tabIndex={0}
                                  className='mt-0.5 block truncate text-xs leading-relaxed text-muted-foreground'
                                >
                                  {description}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent
                                side='top'
                                align='start'
                                className='max-w-sm rounded-md bg-popover p-3 text-sm text-popover-foreground shadow-md [&>svg]:fill-popover'
                              >
                                <div className='space-y-2'>
                                  <div className='flex items-center gap-2 border-b pb-2 font-semibold'>
                                    <FileCode2
                                      aria-hidden='true'
                                      className='size-4 shrink-0'
                                    />
                                    <span className='break-all'>{testName}</span>
                                  </div>
                                  <p className='break-words whitespace-normal'>
                                    {description}
                                  </p>
                                  {projectsForTest.length > 0 && (
                                    <div className='flex items-center gap-1.5 border-t pt-2 text-xs text-muted-foreground'>
                                      <Layers
                                        aria-hidden='true'
                                        className='size-3.5 shrink-0'
                                      />
                                      <span>{projectsForTest.join(', ')}</span>
                                    </div>
                                  )}
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className='mt-0.5 block text-xs text-muted-foreground'>
                              Sin descripción
                            </span>
                          )}
                        </span>
                      </label>
                      <span className={hoverActionsClass}>
                        {onRunTest && (
                          <Button
                            type='button'
                            size='icon'
                            variant='ghost'
                            className='size-7'
                            disabled={running}
                            onClick={() => onRunTest(id)}
                            aria-label={`Ejecutar solo ${id}`}
                            title='Ejecutar solo este test con la configuración vigente'
                          >
                            <Play className='size-3.5' />
                          </Button>
                        )}
                        <Button
                          type='button'
                          size='icon'
                          variant='ghost'
                          className='size-7'
                          onClick={() => onViewFile(file)}
                          aria-label={`Ver contenido de ${file}`}
                          title={`Ver contenido de ${file}`}
                        >
                          <Eye className='size-3.5' />
                        </Button>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
        {hasMore ? (
          <div
            ref={sentinelRef}
            className='flex items-center justify-center gap-2 py-3'
          >
            <span className='text-xs text-muted-foreground'>
              Mostrando {renderedCount} de {total}
            </span>
            <Button size='sm' variant='outline' onClick={loadMore}>
              Mostrar más
            </Button>
          </div>
        ) : null}
      </div>
    </ScrollArea>
  )
}

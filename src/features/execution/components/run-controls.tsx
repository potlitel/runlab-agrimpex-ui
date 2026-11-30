import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { TestTree } from '@/types/contract'
import { Play, Square } from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import { useProfileStore } from '@/stores/profileStore'
import { envApi, profilesApi } from '@/lib/api'
import { fadeIn } from '@/lib/motion'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { LearnMore } from '@/components/learn-more'
import { AnimatedNumber } from '@/components/motion/animated-number'
import type { RunOptions } from '../use-execution'

type RunControlsProps = {
  tree?: TestTree
  selected: string[]
  running: boolean
  runPending: boolean
  abortPending: boolean
  onRun: (options: RunOptions) => void
  onAbort: () => void
  parseParams: (text: string) => Record<string, string>
  /** Proyecto sugerido desde el filtro del catálogo; se aplica al seleccionar tests. */
  preferredProject?: string
}

type EnvSource = 'none' | 'file' | 'saved'

export function RunControls({
  tree,
  selected,
  running,
  runPending,
  abortPending,
  onRun,
  onAbort,
  parseParams,
  preferredProject,
}: RunControlsProps) {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const [project, setProject] = useState<string | null>(null)
  const [grep, setGrep] = useState('')
  const [workers, setWorkers] = useState('')
  const [envSource, setEnvSource] = useState<EnvSource>('none')
  const [envFile, setEnvFile] = useState('')
  const [profileName, setProfileName] = useState('')
  const [useDocker, setUseDocker] = useState(false)
  const [waitForApps, setWaitForApps] = useState(false)
  const [requireApps, setRequireApps] = useState(false)
  const [autoStartApps, setAutoStartApps] = useState(false)
  const [paramsText, setParamsText] = useState('')

  const filesQuery = useQuery({
    queryKey: ['env', activeProfileId, 'files'],
    queryFn: () => envApi.files(),
    enabled: !!activeProfileId,
    staleTime: 30_000,
    retry: false,
  })
  const savedQuery = useQuery({
    queryKey: ['env', activeProfileId, 'saved'],
    queryFn: () => profilesApi.list(),
    enabled: !!activeProfileId,
    staleTime: 30_000,
    retry: false,
  })

  const envFiles = filesQuery.data?.files ?? []
  const savedNames = Object.keys(savedQuery.data ?? {})
  const resolvedEnvFile =
    envSource === 'file'
      ? envFile && envFiles.includes(envFile)
        ? envFile
        : (envFiles[0] ?? '')
      : ''
  const resolvedProfileName =
    envSource === 'saved'
      ? profileName && savedNames.includes(profileName)
        ? profileName
        : (savedNames[0] ?? '')
      : ''

  const projects = tree?.projects ?? []
  // Un único project es default; con varios, la elección es obligatoria.
  const projectValue =
    project && projects.includes(project)
      ? project
      : projects.length === 1
        ? projects[0]
        : ''

  const environmentLabel =
    envSource === 'file'
      ? resolvedEnvFile || 'Archivo .env del proyecto'
      : envSource === 'saved'
        ? resolvedProfileName || 'Entorno guardado'
        : 'Por defecto del proyecto'
  // Con un único `--project`, el resto del catálogo no forma parte de la corrida.
  const excludedProjects = projects.filter((name) => name !== projectValue)
  const notExecutedLabel = projectValue
    ? excludedProjects.length
      ? excludedProjects.join(', ')
      : 'Ninguno'
    : projects.length
      ? projects.join(', ')
      : 'Ningún proyecto ejecutable'

  useEffect(() => {
    if (!preferredProject) return
    if (selected.length === 0) return
    if (!projects.includes(preferredProject)) return
    const timer = setTimeout(() => {
      setProject((current) => (current === preferredProject ? current : preferredProject))
    }, 0)
    return () => clearTimeout(timer)
  }, [preferredProject, selected.length, projects])

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!projectValue) return
    const params = parseParams(paramsText)
    onRun({
      testIds: selected,
      project: projectValue,
      grep: grep.trim() || undefined,
      workers: workers.trim() || undefined,
      profileName: resolvedProfileName || undefined,
      envFile: resolvedEnvFile || undefined,
      useDocker,
      params: Object.keys(params).length ? params : undefined,
      waitForApps,
      requireApps,
      autoStart: autoStartApps,
    })
  }

  return (
    <Card data-tour-step='run-controls' className='h-fit'>
      <CardHeader className='border-b pb-4'>
        <CardTitle>Configuración de corrida</CardTitle>
        <p className='mt-1 text-sm text-muted-foreground'>
          Parámetros de la ejecución para el perfil activo
        </p>
      </CardHeader>
      <CardContent>
        <form className='space-y-4' onSubmit={handleSubmit}>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='run-project'>Proyecto</Label>
              {projects.length > 1 ? (
                <Select
                  value={projectValue || undefined}
                  onValueChange={(value) => setProject(value)}
                >
                  <SelectTrigger
                    id='run-project'
                    className='w-full'
                    aria-required='true'
                  >
                    <SelectValue placeholder='Selecciona un proyecto' />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p
                  id='run-project'
                  className='min-h-9 rounded-md border bg-muted/20 px-3 py-2 text-sm font-medium'
                >
                  {projectValue || 'Sin proyectos en el catálogo'}
                </p>
              )}
              {projects.length > 1 && !projectValue ? (
                <p className='text-xs text-destructive'>
                  Selecciona un proyecto para ejecutar.
                </p>
              ) : null}
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='run-workers'>Workers</Label>
              <Input
                id='run-workers'
                value={workers}
                onChange={(event) => setWorkers(event.target.value)}
                placeholder='Auto'
                inputMode='numeric'
              />
            </div>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='run-grep'>Filtro grep</Label>
            <Input
              id='run-grep'
              value={grep}
              onChange={(event) => setGrep(event.target.value)}
              placeholder='Ej. @smoke'
              className='font-mono'
            />
          </div>

          <div className='space-y-3 rounded-md border p-3'>
            <div className='space-y-1.5'>
              <div className='flex items-center gap-2'>
                <Label htmlFor='run-env-source'>Fuente de variables</Label>
                <LearnMore
                  triggerProps={{
                    'aria-label': 'Ayuda sobre fuentes de entorno',
                  }}
                >
                  El «Entorno guardado del perfil» tiene prioridad sobre el
                  «Archivo .env del proyecto» cuando ambos están disponibles.
                  Con «Por defecto del proyecto» se usa el entorno del proyecto;
                  los parámetros KEY=VALUE de abajo se combinan al ejecutar.
                </LearnMore>
              </div>
              <Select
                value={envSource}
                onValueChange={(value) => setEnvSource(value as EnvSource)}
              >
                <SelectTrigger id='run-env-source' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='none'>Por defecto del proyecto</SelectItem>
                  <SelectItem value='file'>
                    Archivo .env del proyecto
                  </SelectItem>
                  <SelectItem value='saved'>
                    Entorno guardado del perfil
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {envSource === 'file' && (
              <div className='space-y-1.5'>
                <Label htmlFor='run-env-file'>Archivo .env</Label>
                {envFiles.length > 0 ? (
                  <Select
                    value={resolvedEnvFile || undefined}
                    onValueChange={setEnvFile}
                  >
                    <SelectTrigger id='run-env-file' className='w-full'>
                      <SelectValue placeholder='Selecciona un archivo' />
                    </SelectTrigger>
                    <SelectContent>
                      {envFiles.map((file) => (
                        <SelectItem key={file} value={file}>
                          {file}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className='text-xs text-muted-foreground'>
                    No se encontraron archivos .env en el proyecto.
                  </p>
                )}
              </div>
            )}

            {envSource === 'saved' && (
              <div className='space-y-1.5'>
                <Label htmlFor='run-profile-name'>Entorno guardado</Label>
                {savedNames.length > 0 ? (
                  <Select
                    value={resolvedProfileName || undefined}
                    onValueChange={setProfileName}
                  >
                    <SelectTrigger id='run-profile-name' className='w-full'>
                      <SelectValue placeholder='Selecciona un entorno' />
                    </SelectTrigger>
                    <SelectContent>
                      {savedNames.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className='text-xs text-muted-foreground'>
                    No hay entornos guardados para este perfil.
                  </p>
                )}
              </div>
            )}

            <p className='text-xs text-muted-foreground'>
              Los parámetros definidos abajo se combinan al ejecutar.
            </p>
          </div>

          <div className='flex items-center justify-between rounded-md border px-3 py-2'>
            <div>
              <Label htmlFor='run-docker'>Usar Docker</Label>
              <p className='text-xs text-muted-foreground'>
                Levanta Selenium Grid antes de ejecutar
              </p>
            </div>
            <Switch
              id='run-docker'
              checked={useDocker}
              onCheckedChange={setUseDocker}
            />
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='run-params'>Variables (KEY=VALUE)</Label>
            <Textarea
              id='run-params'
              value={paramsText}
              onChange={(event) => setParamsText(event.target.value)}
              placeholder={'API_URL=https://…\nUSER=qa'}
              className='min-h-20 font-mono text-xs'
            />
            <p className='text-xs text-muted-foreground'>
              Una variable por línea; se envían como `params`.
            </p>
          </div>

          <div className='space-y-2 rounded-md border p-3'>
            <p className='text-sm font-medium'>Aplicaciones bajo prueba</p>
            <p className='text-xs text-muted-foreground'>
              Opcional. No confunde apps bajo prueba con proyectos Playwright.
            </p>
            <label className='flex cursor-pointer items-center justify-between gap-2 text-sm'>
              <span>Esperar aplicaciones antes de ejecutar</span>
              <Switch checked={waitForApps} onCheckedChange={setWaitForApps} />
            </label>
            <label className='flex cursor-pointer items-center justify-between gap-2 text-sm'>
              <span>Requerir aplicaciones listas</span>
              <Switch checked={requireApps} onCheckedChange={setRequireApps} disabled={!waitForApps} />
            </label>
            <label className='flex cursor-pointer items-center justify-between gap-2 text-sm'>
              <span>Auto-iniciar aplicaciones gestionadas</span>
              <Switch checked={autoStartApps} onCheckedChange={setAutoStartApps} disabled={!waitForApps} />
            </label>
          </div>

          <div className='rounded-md border p-3 text-sm' data-testid='run-scope'>
            <p className='font-medium'>Alcance de la corrida</p>
            <dl className='mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2'>
              <div>
                <dt className='inline font-medium text-foreground'>Proyecto(s) especificado(s): </dt>
                <dd className='inline'>
                  {projectValue || 'Ninguno; no se ejecuta ningún proyecto'}
                </dd>
              </div>
              <div>
                <dt className='inline font-medium text-foreground'>No se ejecutan: </dt>
                <dd className='inline'>{notExecutedLabel}</dd>
              </div>
              <div>
                <dt className='inline font-medium text-foreground'>Tests seleccionados: </dt>
                <dd className='inline'>{selected.length}</dd>
              </div>
              <div>
                <dt className='inline font-medium text-foreground'>Entorno: </dt>
                <dd className='inline'>{environmentLabel}</dd>
              </div>
              <div>
                <dt className='inline font-medium text-foreground'>Docker: </dt>
                <dd className='inline'>{useDocker ? 'Sí' : 'No'}</dd>
              </div>
            </dl>
          </div>

          <Separator />

          <div className='flex items-center gap-2'>
            <Button type='submit' disabled={!projectValue || running}>
              <Play className='size-4' />
              <AnimatePresence mode='wait' initial={false}>
                <m.span
                  key={runPending ? 'pending' : 'idle'}
                  variants={fadeIn}
                  initial='hidden'
                  animate='show'
                  exit='exit'
                >
                  {runPending ? (
                    'Iniciando…'
                  ) : selected.length > 0 ? (
                    <>
                      Ejecutar <AnimatedNumber value={selected.length} /> test
                      {selected.length === 1 ? '' : 's'}
                    </>
                  ) : (
                    'Ejecutar tests'
                  )}
                </m.span>
              </AnimatePresence>
            </Button>
            <Button
              type='button'
              variant='outline'
              onClick={onAbort}
              disabled={!running || abortPending}
            >
              <Square className='size-4' />
              <AnimatePresence mode='wait' initial={false}>
                <m.span
                  key={abortPending ? 'pending' : 'idle'}
                  variants={fadeIn}
                  initial='hidden'
                  animate='show'
                  exit='exit'
                >
                  {abortPending ? 'Abortando…' : 'Abortar'}
                </m.span>
              </AnimatePresence>
            </Button>
          </div>
          <AnimatePresence initial={false}>
            {selected.length === 0 && (
              <m.p
                key='selection-hint'
                variants={fadeIn}
                initial='hidden'
                animate='show'
                exit='exit'
                className='text-xs text-muted-foreground'
              >
                Sin selección se ejecutarán todos los tests del proyecto.
              </m.p>
            )}
          </AnimatePresence>
        </form>
      </CardContent>
    </Card>
  )
}

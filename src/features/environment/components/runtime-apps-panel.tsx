import { Activity, AlertCircle, Play, RefreshCw, Square } from 'lucide-react'
import type { RuntimeAppsSnapshot } from '@/types/contract'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const STATUS_LABEL: Record<string, string> = {
  running: 'En ejecución',
  starting: 'Iniciando',
  down: 'Caída',
  unknown: 'Desconocido',
  'not-configured': 'No configurada',
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  running: 'default',
  starting: 'secondary',
  down: 'destructive',
  unknown: 'outline',
  'not-configured': 'outline',
}

function counter(snapshot?: RuntimeAppsSnapshot) {
  const apps = snapshot?.apps ?? []
  if (apps.length === 0) return '0/0'
  const running = apps.filter((a) => a.status === 'running').length
  return `${running}/${apps.length}`
}

export function RuntimeAppsPanel({
  snapshot,
  isLoading,
  onCheck,
  onStart,
  onStop,
  checking,
  actionId,
}: {
  snapshot?: RuntimeAppsSnapshot
  isLoading?: boolean
  onCheck: (id?: string) => void
  onStart: (id: string) => void
  onStop: (id: string) => void
  checking?: boolean
  actionId?: string | null
}) {
  const apps = snapshot?.apps ?? []
  return (
    <Card data-testid='runtime-apps-panel'>
      <CardHeader className='space-y-1 pb-3'>
        <div className='flex items-center justify-between gap-2'>
          <CardTitle className='text-sm font-medium'>
            Proyecto(s) especificado(s) / aplicaciones en ejecución
          </CardTitle>
          <div className='flex items-center gap-2'>
            <Badge variant={snapshot?.allRunning ? 'default' : 'outline'}>{counter(snapshot)}</Badge>
            <Button size='sm' variant='outline' onClick={() => onCheck()} disabled={checking || isLoading}>
              <RefreshCw className={checking ? 'size-4 animate-spin' : 'size-4'} />
              Comprobar
            </Button>
          </div>
        </div>
        <p className='text-xs text-muted-foreground'>
          Readiness de aplicaciones bajo prueba, separado de los proyectos Playwright.
        </p>
      </CardHeader>
      <CardContent className='space-y-3'>
        {apps.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            No hay aplicaciones bajo prueba configuradas para este perfil.
          </p>
        ) : (
          apps.map((app) => {
            const busy = actionId === app.id
            return (
              <div key={app.id} className='rounded-md border p-3'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='min-w-0 space-y-1'>
                    <div className='flex items-center gap-2'>
                      <Activity className='size-4 text-muted-foreground' />
                      <span className='font-medium'>{app.name}</span>
                      <Badge variant={STATUS_VARIANT[app.status] ?? 'outline'}>
                        {STATUS_LABEL[app.status] ?? app.status}
                      </Badge>
                      {app.managed ? <Badge variant='secondary'>gestionada</Badge> : null}
                    </div>
                    <p className='truncate text-xs text-muted-foreground'>{app.healthUrl}</p>
                    {app.lastError ? (
                      <p className='flex items-center gap-1 text-xs text-destructive'>
                        <AlertCircle className='size-3' />
                        {app.lastError}
                      </p>
                    ) : null}
                  </div>
                  <div className='flex items-center gap-2'>
                    <Button size='sm' variant='outline' onClick={() => onCheck(app.id)} disabled={busy || checking}>
                      Comprobar
                    </Button>
                    <Button size='sm' variant='outline' onClick={() => onStart(app.id)} disabled={busy || app.status === 'running'}>
                      <Play className='size-4' />
                      Levantar
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => onStop(app.id)}
                      disabled={busy || !app.managed}
                      title={app.managed ? 'Detener proceso gestionado' : 'No se puede detener un proceso externo'}
                    >
                      <Square className='size-4' />
                      Detener
                    </Button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

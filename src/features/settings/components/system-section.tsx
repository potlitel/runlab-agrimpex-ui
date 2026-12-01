import { useState } from 'react'
import { Download, Eraser, RefreshCw, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { SystemUpdate, SystemUpdateRepoStatus, DeploymentView, SystemDeploymentMode, SystemDeployment } from '@/types/contract'
import { deploymentView } from '../system-updates'
import { repoStatusView } from '../system-updates'
import type { SystemUpdateResult, useSystemSettings } from '../use-system-settings'

type Props = {
  settings: ReturnType<typeof useSystemSettings>
}

function UpdateResultBanner({ result }: { result: SystemUpdateResult }) {
  const { data } = result
  const updated = (data.results ?? []).filter((repo) => repo.updated === true)
  const unchanged = (data.results ?? []).filter((repo) => repo.updated !== true)

  if (data.disabled) {
    return (
      <div role='alert' className='rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm'>
        La actualización remota está deshabilitada: falta <code>UPDATE_TOKEN</code> en el backend.
      </div>
    )
  }

  if (data.error) {
    return (
      <div role='alert' className='rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'>
        {data.error}
      </div>
    )
  }

  if (data.success === false) {
    return (
      <div role='alert' className='rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'>
        La API no confirmó la actualización.
      </div>
    )
  }

  return (
    <div role='status' className='rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm'>
      <p className='font-medium'>
        {data.success ? 'Actualización procesada' : 'Solicitud procesada'}
        <span className='ms-2 font-normal text-muted-foreground'>
          {new Date(result.at).toLocaleTimeString()}
        </span>
      </p>
      {data.results && data.results.length > 0 ? (
        <ul className='mt-1 space-y-0.5 text-xs text-muted-foreground'>
          {updated.length > 0 && (
            <li>
              Actualizados: {updated.map((repo) => String(repo.label ?? repo.key ?? 'repo')).join(', ')}
            </li>
          )}
          {unchanged.length > 0 && (
            <li>
              Sin cambios: {unchanged.map((repo) => String(repo.label ?? repo.key ?? 'repo')).join(', ')}
            </li>
          )}
        </ul>
      ) : (
        <p className='mt-1 text-xs text-muted-foreground'>La API no devolvió detalle por repositorio.</p>
      )}
    </div>
  )
}

function RepoRow({ repo, index, mode }: { repo: SystemUpdateRepoStatus; index: number; mode?: SystemDeploymentMode }) {
  const view = repoStatusView(repo, index, { mode })

  return (
    <div className='rounded-md border p-3 text-sm'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='font-medium'>{view.title}</span>
        <Badge variant={view.badgeVariant}>{view.badgeLabel}</Badge>
      </div>
      <p className='mt-1 text-xs text-muted-foreground'>{view.summary}</p>

      {view.facts.length > 0 && (
        <dl className='mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2'>
          {view.facts.map((fact) => (
            <div key={fact.label} className='flex gap-1'>
              <dt className='text-muted-foreground'>{fact.label}:</dt>
              <dd className='min-w-0 break-all'>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {view.warning && (
        <p className='mt-2 text-xs text-amber-600 dark:text-amber-400'>{view.warning}</p>
      )}

      <details className='mt-2'>
        <summary className='cursor-pointer text-xs text-muted-foreground'>Ver datos crudos</summary>
        <pre className='mt-2 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground'>
          {JSON.stringify(repo, null, 2)}
        </pre>
      </details>
    </div>
  )
}

function EnabledBadge({ enabled, loading, deployment }: { enabled: boolean | null; loading: boolean; deployment?: DeploymentView }) {
  if (loading) return <Badge data-testid="enabled-badge" variant='secondary'>Consultando…</Badge>
  if (enabled === null) return <Badge data-testid="enabled-badge" variant='outline'>Estado desconocido</Badge>
  if (deployment) {
    if (deployment.mode === 'image') {
      return <Badge data-testid="enabled-badge" variant={deployment.badgeVariant}>{deployment.badgeLabel}</Badge>
    }
    if (deployment.mode === 'mixed') {
      return <Badge data-testid="enabled-badge" variant={deployment.badgeVariant}>{deployment.badgeLabel}</Badge>
    }
    if (deployment.mode === 'git') {
      return <Badge data-testid="enabled-badge" variant={deployment.badgeVariant}>{deployment.badgeLabel}</Badge>
    }
  }
  return enabled ? (
    <Badge data-testid="enabled-badge" variant='default'>Actualización remota habilitada</Badge>
  ) : (
    <Badge data-testid="enabled-badge" variant='secondary'>Actualización remota deshabilitada</Badge>
  )
}

export function SystemSection({ settings }: Props) {
  const [token, setToken] = useState('')
  const enabled = settings.enabled
  const repos = settings.updates?.repos ?? []
  const deploymentViewData = deploymentView(settings.deployment)

  async function onUpdate() {
    try {
      const result: SystemUpdate = await settings.update(token)
      if (result.success !== false && !result.error && !result.disabled) setToken('')
    } catch {
      // El error se muestra en el banner del hook; el token se conserva.
    }
  }

  async function onClear() {
    try {
      await settings.clearLogs(token)
    } catch {
      // El toast del hook informa el rechazo; los eventos siguen visibles.
    }
  }

  const clearDisabled =
    settings.clearing ||
    !token.trim() ||
    !settings.historyAvailable ||
    settings.logs.length === 0

  return (
    <div className='space-y-4'>
      <Card>
        <CardHeader>
          <div className='flex items-start justify-between gap-3'>
            <div>
              <CardTitle>Actualizaciones del sistema</CardTitle>
              <CardDescription>
                Estado de repositorios y ejecución de actualización remota.
              </CardDescription>
            </div>
            <Button
              variant='outline'
              size='sm'
              onClick={settings.refetch}
              disabled={settings.refreshing}
            >
              <RefreshCw className={settings.refreshing ? 'size-4 animate-spin' : 'size-4'} /> Actualizar
            </Button>
          </div>
        </CardHeader>
        <CardContent className='space-y-4'>
          {settings.error && (
            <p role='alert' className='rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive'>
              {settings.error}
            </p>
          )}

          <div className='flex items-center gap-2'>
            <EnabledBadge enabled={enabled} loading={settings.loading} deployment={deploymentViewData} />
             {deploymentViewData && (
               <div className='ml-2 text-sm text-muted-foreground'>
                 {deploymentViewData.summary}
               </div>
             )}
          </div>

          {repos.length > 0 ? (
            <div className='space-y-2'>
              {repos.map((repo, idx) => (
                <RepoRow key={`${String(repo.key ?? idx)}-${idx}`} repo={repo} index={idx} mode={deploymentViewData.mode === 'unknown' ? undefined : deploymentViewData.mode} />
              ))}
            </div>
          ) : settings.loading ? (
            <p className='text-sm text-muted-foreground'>Consultando estado…</p>
          ) : (
            !settings.error && (
              <p className='text-sm text-muted-foreground'>Sin repositorios reportados.</p>
            )
          )}

          <div className='space-y-3 rounded-md border p-4'>
            <div className='flex items-start gap-2'>
              <ShieldAlert className='mt-0.5 size-4 text-muted-foreground' />
              <p className='text-sm text-muted-foreground'>
                La actualización ejecuta operaciones en el servidor. Requiere el token configurado en el backend
                (<code>UPDATE_TOKEN</code>) y no se almacena en el cliente.
              </p>
              {deploymentViewData && deploymentViewData.mode === 'image' && (
                <div className='mt-2 p-2 bg-gray-50 border rounded-md text-sm text-gray-700'>
                  <strong>Actualización en modo imagen:</strong> La auto-actualización está deshabilitada.
                  Reconstruye las imágenes con <code>docker compose up -d --build</code> y recarga esta página.
                </div>
              )}
            </div>
            <div className='grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end'>
              <div className='space-y-1.5'>
                <Label htmlFor='update-token'>Token de actualización</Label>
                <Input
                  id='update-token'
                  type='password'
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder='Ingresa el token'
                  autoComplete='off'
                />
              </div>
              <Button onClick={() => void onUpdate()} disabled={settings.updating || !token.trim()}>
                <Download className='size-4' /> {settings.updating ? 'Actualizando…' : 'Ejecutar actualización'}
              </Button>
            </div>

            {enabled === false && (
              <p className='text-xs text-muted-foreground'>
                El backend reporta la función como deshabilitada; la solicitud puede ser rechazada si no hay token configurado.
              </p>
            )}

            {settings.updateError && (
              <div role='alert' className='rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'>
                {settings.updateError}
              </div>
            )}

            {settings.lastResult && <UpdateResultBanner result={settings.lastResult} />}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='border-b pb-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <CardTitle>Eventos del sistema</CardTitle>
            <Button size='sm' variant='outline' onClick={() => void onClear()} disabled={clearDisabled}>
              {settings.clearing ? (
                <RefreshCw className='size-4 animate-spin' />
              ) : (
                <Eraser className='size-4' />
              )}
              {settings.clearing ? 'Limpiando…' : 'Limpiar'}
            </Button>
          </div>
        </CardHeader>
        <CardContent className='space-y-2 p-0'>
          {!settings.historyAvailable && !settings.logsLoading && (
            <p className='border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground'>
              Historial no disponible: se muestran solo los eventos en vivo.
              {settings.logsError ? ` (${settings.logsError})` : ''}
            </p>
          )}
          {settings.historyAvailable && !token.trim() && settings.logs.length > 0 && (
            <p className='border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground'>
              Ingresa el token de actualización para limpiar la bitácora persistida.
            </p>
          )}
          <ScrollArea className='h-56'>
            <div className='space-y-1 p-4 font-mono text-xs'>
              {settings.logs.length === 0 ? (
                <p className='font-sans text-sm text-muted-foreground'>
                  {settings.logsLoading ? 'Cargando historial…' : 'Sin eventos recibidos.'}
                </p>
              ) : (
                settings.logs.map((log, index) => (
                  <div
                    key={log.id ?? `${log.at}-${log.message}-${index}`}
                    className={
                      log.type === 'error'
                        ? 'text-destructive'
                        : log.type === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ''
                    }
                  >
                    <span className='me-2 text-muted-foreground'>
                      {new Date(log.at).toLocaleTimeString()}
                    </span>
                    {log.message}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}

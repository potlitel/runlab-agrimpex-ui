import type {
  SystemDeployment,
  SystemDeploymentMode,
  SystemUpdateLogEntry,
  SystemUpdateRepoStatus,
} from '@/types/contract'

export const MAX_SYSTEM_LOGS = 200

export type RepoBadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline'

export interface RepoFact {
  label: string
  value: string
}

export interface RepoStatusView {
  key: string
  title: string
  badgeLabel: string
  badgeVariant: RepoBadgeVariant
  summary: string
  facts: RepoFact[]
  warning?: string
  isError: boolean
}

export interface DeploymentView {
  mode: SystemDeploymentMode | 'unknown'
  badgeLabel: string
  badgeVariant: RepoBadgeVariant
  summary: string
  hint?: string
  updateCommand?: string
  canUpdate: boolean
}

/**
 * Traduce el modo de despliegue a textos estables. La UI usa `canUpdate` para
 * decidir si muestra la acción de auto-actualización o las instrucciones de
 * reconstrucción de la imagen.
 */
export function deploymentView(deployment?: SystemDeployment | null): DeploymentView {
  if (!deployment) {
    return {
      mode: 'unknown',
      badgeLabel: 'Modo de despliegue desconocido',
      badgeVariant: 'outline',
      summary: 'La API no informó cómo está desplegado el dashboard.',
      canUpdate: true,
    }
  }

  const environment = deployment.environment === 'production' ? 'producción' : 'desarrollo'
  const command = deployment.updateCommand

  if (deployment.mode === 'image') {
    return {
      mode: 'image',
      badgeLabel: 'Imagen Docker',
      badgeVariant: 'secondary',
      summary:
        deployment.reason ??
        'El dashboard corre desde una imagen Docker sin checkouts git.',
      hint: 'Para actualizar, reconstruye las imágenes y recarga esta página.',
      updateCommand: command ?? 'docker compose up -d --build',
      canUpdate: false,
    }
  }

  if (deployment.mode === 'mixed') {
    return {
      mode: 'mixed',
      badgeLabel: 'Repositorios mixtos',
      badgeVariant: 'outline',
      summary:
        deployment.reason ??
        'Uno de los servicios no tiene checkout git; la auto-actualización requiere ambos.',
      hint: 'Revisa los servicios sin git antes de reintentar la auto-actualización.',
      updateCommand: command,
      canUpdate: false,
    }
  }

  const allowed = deployment.canUpdate === true
  return {
    mode: 'git',
    badgeLabel: `Git · ${environment}`,
    badgeVariant: allowed ? 'default' : 'secondary',
    summary: allowed
      ? `Checkouts git en ${environment}: la auto-actualización está disponible con el token.`
      : (deployment.reason ?? 'La auto-actualización está deshabilitada.'),
    hint:
      !allowed && deployment.environment === 'production'
        ? 'Habilítala con RUNLABQA_ALLOW_SELF_UPDATE=true y reinicia la API, o reconstruye las imágenes.'
        : undefined,
    updateCommand: command,
    canUpdate: allowed,
  }
}

function asText(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function asCount(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return value
}

/**
 * Traduce el estado heterogéneo que devuelve la API a una vista estable.
 * Prioridad: error → actualizado → pendiente por `behind` → cambios locales → al día.
 */
export function repoStatusView(
  repo: SystemUpdateRepoStatus,
  index = 0,
  options: { mode?: SystemDeploymentMode } = {}
): RepoStatusView {
  const key = asText(repo.key) ?? `repo-${index + 1}`
  const title = asText(repo.label) ?? key
  const branch = asText(repo.branch)
  const head = asText(repo.head)
  const error = asText(repo.error)
  const behind = asCount(repo.behind)
  const ahead = asCount(repo.ahead)
  const dirty = asCount(repo.dirty)

  const facts: RepoFact[] = []
  if (branch) facts.push({ label: 'Rama', value: branch })
  if (head) facts.push({ label: 'Commit', value: head })
  if (behind !== undefined) {
    facts.push({
      label: 'Pendientes',
      value: behind > 0 ? `${behind} commit(s) por detrás` : 'Sin commits pendientes',
    })
  }
  if (ahead !== undefined && ahead > 0) {
    facts.push({ label: 'Por delante', value: `${ahead} commit(s) locales` })
  }
  if (dirty !== undefined && dirty > 0) {
    facts.push({ label: 'Cambios locales', value: `${dirty} archivo(s) modificados` })
  }

  const warning =
    dirty !== undefined && dirty > 0
      ? `${dirty} archivo(s) con cambios locales; la actualización puede rechazarse hasta resolverlos.`
      : undefined

  if (repo.ok === false || error) {
    // En modo mixto (o imagen) un servicio sin `.git` no es un fallo rojo:
    // es la explicación de por qué la auto-actualización no está disponible.
    const missingGit =
      options.mode !== undefined &&
      options.mode !== 'git' &&
      (!error || /repositorio git/i.test(error))

    if (missingGit) {
      return {
        key,
        title,
        badgeLabel: 'Sin git',
        badgeVariant: 'outline',
        summary: repo.dir
          ? `Sin checkout git en ${repo.dir}.`
          : 'Este servicio no tiene checkout git.',
        facts,
        warning: 'Se actualiza con la imagen Docker, no con git.',
        isError: false,
      }
    }

    return {
      key,
      title,
      badgeLabel: 'Error',
      badgeVariant: 'destructive',
      summary: error ?? 'No es un repositorio git o no se pudo consultar.',
      facts,
      warning,
      isError: true,
    }
  }

  if (repo.updated === true) {
    return {
      key,
      title,
      badgeLabel: 'Actualizado',
      badgeVariant: 'default',
      summary: repo.installed === true ? 'Actualizado e instalado' : 'Actualizado',
      facts,
      warning,
      isError: false,
    }
  }

  if (behind !== undefined && behind > 0) {
    return {
      key,
      title,
      badgeLabel: 'Pendiente',
      badgeVariant: 'secondary',
      summary: `${behind} commit(s) por detrás de origin`,
      facts,
      warning,
      isError: false,
    }
  }

  if (dirty !== undefined && dirty > 0) {
    return {
      key,
      title,
      badgeLabel: 'Cambios locales',
      badgeVariant: 'outline',
      summary: `${dirty} archivo(s) modificados sin commitear`,
      facts,
      warning,
      isError: false,
    }
  }

  if (repo.ok === true) {
    return {
      key,
      title,
      badgeLabel: 'Al día',
      badgeVariant: 'outline',
      summary: 'Sin actualizaciones pendientes',
      facts,
      warning,
      isError: false,
    }
  }

  return {
    key,
    title,
    badgeLabel: 'Sin datos',
    badgeVariant: 'outline',
    summary: 'El backend no reportó estado para este repositorio.',
    facts,
    warning,
    isError: false,
  }
}

function normalizeLog(entry: SystemUpdateLogEntry): SystemUpdateLogEntry | null {
  if (!entry || typeof entry !== 'object') return null
  const message = asText(entry.message)
  if (!message) return null
  const at =
    typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : 0
  const type = asText(entry.type)
  const id = asText(entry.id)
  return {
    ...entry,
    ...(id ? { id } : {}),
    at,
    message,
    ...(type ? { type } : {}),
  }
}

/**
 * Fusiona el historial persistido con los eventos del socket.
 * Deduplica por `id` y, como respaldo, por contenido (`at|type|message`).
 */
export function mergeSystemLogs(
  persisted: readonly SystemUpdateLogEntry[],
  live: readonly SystemUpdateLogEntry[],
  max = MAX_SYSTEM_LOGS
): SystemUpdateLogEntry[] {
  if (max <= 0) return []
  const seenIds = new Set<string>()
  const seenContent = new Set<string>()
  const merged: SystemUpdateLogEntry[] = []

  for (const raw of [...persisted, ...live]) {
    const entry = normalizeLog(raw)
    if (!entry) continue
    const id = typeof entry.id === 'string' ? entry.id : undefined
    const content = `${entry.at}|${entry.type ?? ''}|${entry.message}`
    if ((id && seenIds.has(id)) || seenContent.has(content)) continue
    if (id) seenIds.add(id)
    seenContent.add(content)
    merged.push(entry)
  }

  merged.sort((a, b) => a.at - b.at)
  return merged.slice(-max)
}

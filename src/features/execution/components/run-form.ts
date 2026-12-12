import type { RunOptions } from '../use-execution'

export type EnvSource = 'none' | 'file' | 'saved'

export type RunFormValues = {
  grep: string
  workers: string
  envSource: EnvSource
  envFile: string
  profileName: string
  useDocker: boolean
  waitForApps: boolean
  requireApps: boolean
  autoStartApps: boolean
  paramsText: string
}

export const DEFAULT_RUN_FORM: RunFormValues = {
  grep: '',
  workers: '',
  envSource: 'none',
  envFile: '',
  profileName: '',
  useDocker: false,
  waitForApps: false,
  requireApps: false,
  autoStartApps: false,
  paramsText: '',
}

/** Proyecto readonly: el del filtro del catálogo, o el único disponible. */
export function resolveRunProject(
  projects: string[],
  preferredProject?: string
): string {
  return preferredProject && projects.includes(preferredProject)
    ? preferredProject
    : projects.length === 1
      ? projects[0]
      : ''
}

/** Constructor único del payload de corrida (submit del formulario y «Play» unitario). */
export function buildRunOptions(args: {
  values: RunFormValues
  testIds: string[]
  projectValue: string
  resolvedEnvFile: string
  resolvedProfileName: string
  parseParams: (text: string) => Record<string, string>
}): RunOptions {
  const {
    values,
    testIds,
    projectValue,
    resolvedEnvFile,
    resolvedProfileName,
    parseParams,
  } = args
  const params = parseParams(values.paramsText)
  return {
    testIds,
    project: projectValue,
    grep: values.grep.trim() || undefined,
    workers: values.workers.trim() || undefined,
    profileName: resolvedProfileName || undefined,
    envFile: resolvedEnvFile || undefined,
    useDocker: values.useDocker,
    params: Object.keys(params).length ? params : undefined,
    waitForApps: values.waitForApps,
    requireApps: values.requireApps,
    autoStart: values.autoStartApps,
  }
}

import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
} from 'axios'
import {
  ApiError,
  type AutomationCheckResponse,
  type AutomationConfig,
  type AutomationInstallStatus,
  type AutomationStatus,
  type BrowseResponse,
  type Config,
  type ConfigSaveResponse,
  type ConfigValidateRequest,
  type ConfigValidateResponse,
  type DetectEnvResponse,
  type DockerAgentsResponse,
  type DockerCheckResponse,
  type DockerStatus,
  type DocsContentResponse,
  type DocsListResponse,
  type DocsScanResponse,
  type EnvFilesResponse,
  type EnvResponse,
  type EnvVar,
  type ErrorImagesResponse,
  type FeatureFlags,
  type HealthDetail,
  type HealthLiveness,
  type JsonDataFileResponse,
  type JsonDataTreeResponse,
  type NotificationReadResponse,
  type NotificationsReadAllResponse,
  type NotificationsResponse,
  type Profile,
  type ProfileAdminListResponse,
  type ReportAnalyticsExportPayload,
  type RuntimeAppsActionResult,
  type RuntimeAppsSnapshot,
  type ReportDetail,
  type ReportListItem,
  type ReportRunExportPayload,
  type ReportsAnalytics,
  type Schedule,
  type ScheduleResponse,
  type SchedulesResponse,
  type PublicConfig,
  type StackConfigResponse,
  type StackConfigSavePayload,
  type SystemUpdate,
  type SystemUpdateLogClearResponse,
  type SystemUpdateLogResponse,
  type TestFileResponse,
  type TestRunRequest,
  type TestRunResponse,
  type TestStatusResponse,
  type TestTree,
  type TxtData,
} from '@/types/contract'
import { profileStore } from '@/stores/profileStore'
import {
  normalizeProfileAvatar,
  type ProfileAvatar,
} from '@/lib/profile-avatar'

// Valor horneado: se usa hasta que el bootstrap aplica la configuración
// pública servida en runtime (Ajustes > Stack permite cambiarla sin rebuild).
export const API_BASE_FALLBACK = import.meta.env.VITE_API_URL || '/api'

let apiBaseUrl = API_BASE_FALLBACK

export const api: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function configureApiBaseUrl(url?: string): void {
  apiBaseUrl = url || API_BASE_FALLBACK
  if (api.defaults) api.defaults.baseURL = apiBaseUrl
}

export function getApiBaseUrl(): string {
  return apiBaseUrl
}

// Request: inyecta perfil activo (sin auth)
api.interceptors.request.use((config) => {
  const profileId = profileStore.getState().activeProfileId
  if (profileId) {
    config.headers = config.headers ?? {}
    config.headers['X-Profile-Id'] = profileId
  }
  return config
})

// Response: devuelve data cruda
api.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error: AxiosError) => {
    const status = error.response?.status ?? 0
    const payload = error.response?.data ?? { message: error.message }
    return Promise.reject(new ApiError(status, payload))
  }
)

// Helper para tipar respuestas (interceptor ya retorna data)
const get = <T>(url: string, params?: unknown, config?: AxiosRequestConfig) =>
  api.get<T, T>(url, { ...config, params })
const post = <T>(
  url: string,
  data?: unknown,
  params?: unknown,
  config?: AxiosRequestConfig
) => api.post<T, T>(url, data, { ...config, params })
const put = <T>(
  url: string,
  data?: unknown,
  params?: unknown,
  config?: AxiosRequestConfig
) => api.put<T, T>(url, data, { ...config, params })
const patch = <T>(url: string, data?: unknown, params?: unknown) =>
  api.patch<T, T>(url, data, { params })
const del = <T>(url: string, params?: unknown) =>
  api.delete<T, T>(url, { params })

const withAdminToken = (token?: string): AxiosRequestConfig | undefined =>
  token ? { headers: { 'x-update-token': token } } : undefined

// ── Config ───────────────────────────────────────────────────────────────
export const configApi = {
  get: () => get<Config>('/config'),
  save: (payload: Config) => post<ConfigSaveResponse>('/config', payload),
  validate: (payload: ConfigValidateRequest) =>
    post<ConfigValidateResponse>('/config/validate', payload),
  detectEnv: (projectPath?: string) =>
    get<DetectEnvResponse>('/config/detect-env', { projectPath }),
  browse: (type: 'folder' | 'file' = 'folder', startPath?: string) =>
    get<BrowseResponse>('/config/browse', { type, startPath }),
}

// ── Notificaciones ───────────────────────────────────────────────────────
export const notificationsApi = {
  list: () => get<NotificationsResponse>('/notifications'),
  markRead: (id: string) =>
    patch<NotificationReadResponse>(
      `/notifications/${encodeURIComponent(id)}/read`
    ),
  markAllRead: () =>
    post<NotificationsReadAllResponse>('/notifications/read-all'),
}

// ── Tests ────────────────────────────────────────────────────────────────
export const testsApi = {
  collect: () => get<TestTree>('/tests/collect'),
  cached: () => get<TestTree>('/tests/cached'),
  run: (
    testIds: string[],
    project: string,
    grep?: string,
    workers?: number | string,
    extra?: Partial<TestRunRequest>
  ) =>
    post<TestRunResponse>('/tests/run', {
      testIds,
      // El proyecto siempre va explícito; la API lo valida antes de ejecutar.
      project,
      ...(grep ? { grep } : {}),
      ...(workers !== undefined ? { workers } : {}),
      ...(extra ?? {}),
    }),
  abort: () => post<{ success: boolean }>('/tests/abort'),
  status: () => get<TestStatusResponse>('/tests/status'),
  getFile: (name: string) => get<TestFileResponse>('/tests/file', { name }),
  saveFile: (name: string, content: string) =>
    post<{ success: boolean }>('/tests/file', { name, content }),
  assetUrl: (relPath: string) => {
    const encodedPath = String(relPath)
      .replace(/\\/g, '/')
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/')
    return `${getApiBaseUrl()}/tests/assets/${encodedPath}`
  },
}

// ── Reports ──────────────────────────────────────────────────────────────
export const reportsApi = {
  list: () => get<ReportListItem[]>('/reports'),
  get: (id: string) => get<ReportDetail>(`/reports/${encodeURIComponent(id)}`),
  analytics: () => get<ReportsAnalytics>('/reports/analytics'),
  exportRun: (id: string) =>
    get<ReportRunExportPayload>(`/reports/${encodeURIComponent(id)}/export`),
  exportAnalytics: () =>
    get<ReportAnalyticsExportPayload>('/reports/analytics/export'),
  delete: (id: string) =>
    del<{ success: boolean }>(`/reports/${encodeURIComponent(id)}`),
  downloadJsonUrl: (id: string) =>
    `${getApiBaseUrl()}/reports/${encodeURIComponent(id)}/download/json`,
  downloadHtmlUrl: (id: string) =>
    `${getApiBaseUrl()}/reports/${encodeURIComponent(id)}/download/html`,
  assetUrl: (id: string, assetPath: string) => {
    const encodedPath = String(assetPath)
      .replace(/\\/g, '/')
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/')
    return `${getApiBaseUrl()}/reports/${encodeURIComponent(id)}/assets/${encodedPath}`
  },
}

// ── Documentación Markdown ───────────────────────────────────────────────
const encodeDocName = (name: string) =>
  String(name)
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')

export const docsApi = {
  /** Lista recursiva de `.md` de la ruta de documentación del perfil. */
  list: () => get<DocsListResponse>('/tests/docs'),
  listDocs: () => get<DocsListResponse>('/tests/docs'),
  getDocs: () => get<DocsListResponse>('/tests/docs'),
  scan: (docsPath?: string | null) =>
    post<DocsScanResponse>(
      '/tests/docs/scan',
      docsPath === undefined || docsPath === null ? {} : { docsPath }
    ),
  scanDocs: (docsPath?: string | null) =>
    post<DocsScanResponse>(
      '/tests/docs/scan',
      docsPath === undefined || docsPath === null ? {} : { docsPath }
    ),
  getFile: (name: string) =>
    get<DocsContentResponse>('/tests/docs/content', { name }),
  content: (name: string) =>
    get<DocsContentResponse>('/tests/docs/content', { name }),
  getContent: (name: string) =>
    get<DocsContentResponse>('/tests/docs/content', { name }),
  open: (name: string) =>
    get<DocsContentResponse>('/tests/docs/content', { name }),
  read: (name: string) =>
    get<DocsContentResponse>('/tests/docs/content', { name }),
  downloadUrl: (name: string) =>
    `${getApiBaseUrl()}/tests/docs/content?name=${encodeDocName(name)}`,
}

// ── Runtime apps (aplicaciones bajo prueba) ──────────────────────────────
export const runtimeApi = {
  status: () => get<RuntimeAppsSnapshot>('/runtime/apps/status'),
  check: (id?: string) =>
    post<RuntimeAppsSnapshot>(
      id
        ? `/runtime/apps/check/${encodeURIComponent(id)}`
        : '/runtime/apps/check'
    ),
  start: (id: string) =>
    post<RuntimeAppsActionResult>(
      `/runtime/apps/${encodeURIComponent(id)}/start`
    ),
  stop: (id: string) =>
    post<RuntimeAppsActionResult>(
      `/runtime/apps/${encodeURIComponent(id)}/stop`
    ),
  startAll: () => post<RuntimeAppsActionResult>('/runtime/apps/start-all'),
  stopAll: () => post<RuntimeAppsActionResult>('/runtime/apps/stop-all'),
}

// ── Env / variables (.env files) ─────────────────────────────────────────
export const envApi = {
  get: (file?: string) => get<EnvResponse>('/env', file ? { file } : undefined),
  list: (file?: string) =>
    get<EnvResponse>('/env', file ? { file } : undefined),
  files: () => get<EnvFilesResponse>('/env/files'),
  save: (vars: EnvVar[], file?: string) =>
    post<{ success: boolean }>('/env', { vars }, file ? { file } : undefined),
  update: (vars: EnvVar[], file?: string) =>
    post<{ success: boolean }>('/env', { vars }, file ? { file } : undefined),
}

// ── Profiles (entornos/variables guardados en el perfil activo) ──────────
export const profilesApi = {
  list: () => get<Record<string, EnvVar[]>>('/profiles'),
  get: () => get<Record<string, EnvVar[]>>('/profiles'),
  create: (name: string, vars: EnvVar[]) =>
    post<{ success: boolean }>(`/profiles/${encodeURIComponent(name)}`, {
      vars,
    }),
  update: (name: string, vars: EnvVar[]) =>
    post<{ success: boolean }>(`/profiles/${encodeURIComponent(name)}`, {
      vars,
    }),
  rename: (name: string, newName: string) =>
    patch<{ success: boolean }>(
      `/profiles/${encodeURIComponent(name)}/rename`,
      { newName }
    ),
  delete: (name: string) =>
    del<{ success: boolean }>(`/profiles/${encodeURIComponent(name)}`),
}

// ── Docker ───────────────────────────────────────────────────────────────
export const dockerApi = {
  check: () => get<DockerCheckResponse>('/docker/check'),
  get: () => get<DockerStatus>('/docker/status'),
  status: () => get<DockerStatus>('/docker/status'),
  containers: () => get<unknown>('/docker/containers'),
  agents: () => get<DockerAgentsResponse>('/docker/agents'),
  startDesktop: () => post<unknown>('/docker/start-desktop'),
  run: (action: string) =>
    post<{ started: boolean }>('/docker/run', { action }),
  stop: () => post<{ stopped: boolean }>('/docker/stop'),
  reportUrl: () => `${getApiBaseUrl()}/docker/report`,
}

// ── Schedules ────────────────────────────────────────────────────────────
export const schedulesApi = {
  list: () => get<SchedulesResponse>('/schedules'),
  get: () => get<SchedulesResponse>('/schedules'),
  create: (payload: Partial<Schedule>) =>
    post<ScheduleResponse>('/schedules', payload),
  update: (id: string, payload: Partial<Schedule>) =>
    put<ScheduleResponse>(`/schedules/${encodeURIComponent(id)}`, payload),
  toggle: (id: string) =>
    patch<ScheduleResponse>(`/schedules/${encodeURIComponent(id)}/toggle`),
  delete: (id: string) =>
    del<{ success: boolean }>(`/schedules/${encodeURIComponent(id)}`),
  runNow: (id: string) =>
    post<{ success: boolean }>(`/schedules/${encodeURIComponent(id)}/run`),
}

// ── Errors (evidencia) ───────────────────────────────────────────────────
export const errorsApi = {
  list: () => get<ErrorImagesResponse>('/errors/images'),
  get: () => get<ErrorImagesResponse>('/errors/images'),
  images: () => get<ErrorImagesResponse>('/errors/images'),
  /** URL de archivo de evidencia en carpeta (imagen/video/trace/context) */
  fileUrl: (name: string) =>
    `${getApiBaseUrl()}/errors/file?name=${encodeURIComponent(name)}`,
  /** @deprecated usar fileUrl */
  imageUrl: (name: string) =>
    `${getApiBaseUrl()}/errors/image?name=${encodeURIComponent(name)}`,
}

// ── Automation ───────────────────────────────────────────────────────────
export const automationApi = {
  get: () => get<AutomationConfig>('/automation/config'),
  getConfig: () => get<AutomationConfig>('/automation/config'),
  saveConfig: (payload: Partial<AutomationConfig>) =>
    post<{ success: boolean }>('/automation/config', payload),
  update: (payload: { installPath: string; branch?: string }) =>
    post<{ started: boolean }>('/automation/update', payload),
  check: () => get<AutomationCheckResponse>('/automation/check'),
  install: (payload: { repoUrl: string; installPath: string }) =>
    post<{ started: boolean }>('/automation/install', payload),
  branches: (installPath: string) =>
    get<{ branches: string[] }>('/automation/branches', { installPath }),
  status: () => get<AutomationStatus>('/automation/status'),
  setupVenv: (projectPath?: string) =>
    post<{ started: boolean }>(
      '/automation/setup-venv',
      projectPath ? { projectPath } : {}
    ),
  setupDeps: (projectPath?: string) =>
    post<{ started: boolean }>(
      '/automation/setup-deps',
      projectPath ? { projectPath } : {}
    ),
  installStatus: (installPath: string) =>
    get<AutomationInstallStatus>('/automation/install-status', { installPath }),
  apply: (payload: {
    projectPath?: string
    pytestCmd?: string
    playwrightCmd?: string
  }) =>
    post<{ success: boolean; projectChanged?: boolean; reset?: unknown }>(
      '/automation/apply',
      payload
    ),
}

// ── Features ─────────────────────────────────────────────────────────────
export const featuresApi = {
  get: () => get<FeatureFlags>('/features'),
  list: () => get<FeatureFlags>('/features'),
  save: (flags: Partial<FeatureFlags>) =>
    post<FeatureFlags>('/features', flags),
  update: (flags: Partial<FeatureFlags>) =>
    post<FeatureFlags>('/features', flags),
}

// ── Txt data ─────────────────────────────────────────────────────────────
export const txtDataApi = {
  get: () => get<TxtData>('/txtdata'),
  list: () => get<TxtData>('/txtdata'),
}

// ── Json data ────────────────────────────────────────────────────────────
export const jsonDataApi = {
  get: () => get<JsonDataTreeResponse>('/jsondata/tree'),
  tree: () => get<JsonDataTreeResponse>('/jsondata/tree'),
  getFile: (folder: string, file: string) =>
    get<JsonDataFileResponse>('/jsondata/file', { folder, file }),
  saveFile: (folder: string, file: string, data: unknown) =>
    post<{ success: boolean; path?: string }>(
      '/jsondata/file',
      { data },
      { folder, file }
    ),
  update: (folder: string, file: string, data: unknown) =>
    post<{ success: boolean; path?: string }>(
      '/jsondata/file',
      { data },
      { folder, file }
    ),
  listSnapshots: (folder: string, file: string) =>
    get<Record<string, unknown>>('/jsondata/snapshots', { folder, file }),
  saveSnapshot: (folder: string, file: string, name: string, data: unknown) =>
    post<{ success: boolean }>(
      `/jsondata/snapshots/${encodeURIComponent(name)}`,
      { data },
      { folder, file }
    ),
  create: (folder: string, file: string, name: string, data: unknown) =>
    post<{ success: boolean }>(
      `/jsondata/snapshots/${encodeURIComponent(name)}`,
      { data },
      { folder, file }
    ),
  deleteSnapshot: (folder: string, file: string, name: string) =>
    del<{ success: boolean }>(
      `/jsondata/snapshots/${encodeURIComponent(name)}`,
      { folder, file }
    ),
  delete: (folder: string, file: string, name: string) =>
    del<{ success: boolean }>(
      `/jsondata/snapshots/${encodeURIComponent(name)}`,
      { folder, file }
    ),
}

// ── Profile admin (gestión de perfiles del dashboard) ────────────────────
function normalizeProfile(profile: Profile): Profile {
  return {
    ...profile,
    avatar: normalizeProfileAvatar(profile.avatar, profile.id),
  }
}

function normalizeProfileList(
  response: ProfileAdminListResponse
): ProfileAdminListResponse {
  return {
    ...response,
    profiles: (response.profiles ?? []).map(normalizeProfile),
  }
}

export const profileAdminApi = {
  list: () =>
    get<ProfileAdminListResponse>('/profile-admin').then(normalizeProfileList),
  get: () =>
    get<ProfileAdminListResponse>('/profile-admin').then(normalizeProfileList),
  create: (
    name: string,
    options: {
      avatar: ProfileAvatar
      testDataSource?: 'defaults' | 'template' | 'active' | 'none'
    }
  ) =>
    post<Profile>('/profile-admin', { name, ...options }).then(
      normalizeProfile
    ),
  updateSettings: (payload: {
    templateProfileId?: string | null
    testDataDefaults?: { txtFolderPath?: string; jsonDataPath?: string }
    createProfileTestDataMode?: 'defaults' | 'template' | 'active' | 'none'
  }) =>
    patch<ProfileAdminListResponse>('/profile-admin/settings', payload).then(
      normalizeProfileList
    ),
  rename: (id: string, name: string) =>
    patch<{ success: boolean }>(
      `/profile-admin/${encodeURIComponent(id)}/rename`,
      { name }
    ),
  update: (id: string, patchData: { name?: string; avatar?: ProfileAvatar }) =>
    patch<Profile>(`/profile-admin/${encodeURIComponent(id)}`, patchData).then(
      normalizeProfile
    ),
  duplicate: (id: string, name: string, avatar?: ProfileAvatar) =>
    post<Profile>(`/profile-admin/${encodeURIComponent(id)}/duplicate`, {
      name,
      ...(avatar ? { avatar } : {}),
    }).then(normalizeProfile),
  activate: (id: string) =>
    patch<{ success: boolean; activeProfileId: string }>(
      `/profile-admin/${encodeURIComponent(id)}/activate`
    ),
  delete: (id: string) =>
    del<{ success: boolean; activeProfileId?: string }>(
      `/profile-admin/${encodeURIComponent(id)}`
    ),
}

// ── System ───────────────────────────────────────────────────────────────
export const systemApi = {
  get: () => get<SystemUpdate>('/system/updates'),
  updates: () => get<SystemUpdate>('/system/updates'),
  health: () => get<HealthLiveness>('/health'),
  healthDetail: () => get<HealthDetail>('/health/detail'),
  update: (token?: string) =>
    api.post<SystemUpdate, SystemUpdate>(
      '/system/update',
      {},
      token ? { headers: { 'x-update-token': token } } : undefined
    ),
  updateLog: (limit?: number) =>
    get<SystemUpdateLogResponse>(
      '/system/update-log',
      limit ? { limit } : undefined
    ),
  clearUpdateLog: (token?: string) =>
    api.delete<SystemUpdateLogClearResponse, SystemUpdateLogClearResponse>(
      '/system/update-log',
      withAdminToken(token)
    ),
}

// ── Configuración pública en runtime ─────────────────────────────────────
// Se sirve como archivo estático en el mismo origen de la UI: así se resuelve
// el huevo y la gallina de necesitar la URL de la API antes de crear axios.
export const publicConfigApi = {
  get: async (): Promise<PublicConfig> => {
    const response = await fetch('/public-config.json', { cache: 'no-store' })
    if (!response.ok)
      throw new Error(`public-config.json respondió ${response.status}`)
    const data = (await response.json()) as Partial<PublicConfig>
    if (
      typeof data?.apiBaseUrl !== 'string' ||
      typeof data.configVersion !== 'number'
    ) {
      throw new Error('public-config.json no tiene el formato esperado')
    }
    return {
      apiBaseUrl: data.apiBaseUrl,
      ...(typeof data.socketUrl === 'string'
        ? { socketUrl: data.socketUrl }
        : {}),
      configVersion: data.configVersion,
    }
  },
}

// ── Configuración central del stack (Ajustes > Stack) ────────────────────
export const stackConfigApi = {
  get: (token?: string) =>
    get<StackConfigResponse>(
      '/system/stack-config',
      undefined,
      withAdminToken(token)
    ),
  save: (token: string, payload: StackConfigSavePayload) =>
    put<StackConfigResponse>(
      '/system/stack-config',
      payload,
      undefined,
      withAdminToken(token)
    ),
  restore: (token: string) =>
    post<StackConfigResponse>(
      '/system/stack-config/restore',
      {},
      undefined,
      withAdminToken(token)
    ),
}

export { ApiError }

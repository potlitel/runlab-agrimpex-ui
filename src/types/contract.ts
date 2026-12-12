/**
 * Tipos del contrato REST/Socket.io con runlab-agrimpex-api.
 * Tipos espejo a mano (sin codegen); todos los payloads de socket incluyen profileId.
 */
import type { ProfileAvatar } from '@/lib/profile-avatar'

export type { AvatarStyleId, ProfileAvatar } from '@/lib/profile-avatar'

// ── Errores ──────────────────────────────────────────────────────────────
export class ApiError extends Error {
  status: number
  payload: unknown

  constructor(status: number, payload: unknown, message?: string) {
    const msg =
      message ??
      (typeof payload === 'object' &&
      payload &&
      'error' in (payload as Record<string, unknown>)
        ? String((payload as Record<string, unknown>).error)
        : `API error ${status}`)
    super(msg)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

// ── Perfil / sesión ──────────────────────────────────────────────────────
export interface Profile {
  id: string
  name: string
  avatar: ProfileAvatar
  createdAt?: string
  [key: string]: unknown
}

export type CreateProfileTestDataMode =
  'defaults' | 'template' | 'active' | 'none'

export interface ProfileTestDataDefaults {
  txtFolderPath: string
  jsonDataPath: string
}

export interface ProfileAdminListResponse {
  activeProfileId: string
  profiles: Profile[]
  templateProfileId?: string | null
  testDataDefaults?: ProfileTestDataDefaults
  createProfileTestDataMode?: CreateProfileTestDataMode
}

export interface ProfilesStatusItem {
  id: string
  running: boolean
  kinds: string[]
}

// ── Config ───────────────────────────────────────────────────────────────
export interface ProjectMcpFeature {
  detected: boolean
  signals?: string[]
}

export interface ProjectFeatures {
  mcp?: ProjectMcpFeature
  [key: string]: unknown
}

export type ScreenshotMode = 'always' | 'only-on-failure' | 'off'
export type VideoMode = 'on' | 'off' | 'retain-on-failure' | 'on-first-retry'
export type TraceMode = 'on' | 'off' | 'retain-on-failure' | 'on-first-retry'
export type ScreenshotImageFormat = 'png' | 'jpeg' | 'jpg'
export type ScreenshotScale = 'css' | 'device'

/** Defaults compartidos con el runner y el helper del kit de Playwright. */
export const EVIDENCE_DEFAULTS = {
  imageFormat: 'png',
  imageQuality: 90,
  scale: 'css',
  screenshotTimeout: 30000,
} as const satisfies Pick<
  Required<EvidenceConfig>,
  'imageFormat' | 'imageQuality' | 'scale'
> & {
  screenshotTimeout: number
}

export interface EvidenceConfig {
  screenshot?: ScreenshotMode
  video?: VideoMode
  trace?: TraceMode
  fullPage?: boolean
  imageFormat?: ScreenshotImageFormat
  imageQuality?: number
  scale?: ScreenshotScale
}

// ── Aplicaciones bajo prueba (runtime) ────────────────────────────────────
export type RuntimeAppStatus =
  'not-configured' | 'unknown' | 'starting' | 'running' | 'down'

export type RuntimeAppHealthExpected = 'http' | '2xx' | 'json'

export type RuntimeAppSource = 'profile' | 'remote-agent' | 'config-error'

/** Configuración explícita por perfil; nunca se infiere de `projectPath`. */
export interface RuntimeApp {
  id: string
  name: string
  cwd?: string
  healthUrl: string
  startCommand?: string[]
  stopCommand?: string[] | null
  autoStart?: boolean
  healthExpected?: RuntimeAppHealthExpected
  startTimeoutMs?: number
  [key: string]: unknown
}

/** Estado público: nunca incluye variables de entorno, tokens ni secretos. */
export interface RuntimeAppStatusInfo {
  id: string
  name: string
  healthUrl: string
  status: RuntimeAppStatus
  checkedAt?: string
  lastRunningAt?: string | null
  lastError?: string
  managed: boolean
  pid?: number | null
  source: RuntimeAppSource
  autoStart?: boolean
  healthExpected?: RuntimeAppHealthExpected
  [key: string]: unknown
}

export interface RuntimeAppsSnapshot {
  profileId: string
  checkedAt: string | null
  allRunning: boolean
  allConfigured: boolean
  apps: RuntimeAppStatusInfo[]
  [key: string]: unknown
}

export interface RuntimeAppsActionResult {
  ok: boolean
  id?: string
  status?: number
  reason?: string
  message?: string
  snapshot?: RuntimeAppsSnapshot
  results?: Record<string, { ok: boolean; reason?: string }>
  [key: string]: unknown
}

export interface Config {
  projectPath?: string
  workstationId?: string
  envPath?: string
  playwrightCmd?: string
  pytestCmd?: string
  txtFolderPath?: string
  seleniumRemoteUrl?: string
  errorImagesPath?: string
  jsonDataPath?: string
  /** Ruta de documentación Markdown; vacío usa `<projectPath>/docs`. */
  docsPath?: string
  /** Adjuntar el reporte Markdown que genere la suite tras cada corrida. */
  testReportEnabled?: boolean
  /** Archivo, carpeta o glob del reporte Markdown (vacío = patrones convencionales). */
  testReportPath?: string
  projectFeatures?: ProjectFeatures
  evidence?: EvidenceConfig
  runtimeApps?: RuntimeApp[]
  waitForApps?: boolean
  requireApps?: boolean
  /** Notificaciones automáticas del perfil. */
  notifications?: NotificationsConfig
  [key: string]: unknown
}

export interface NotificationsConfig {
  /** Habilita las notificaciones automáticas del perfil. */
  enabled: boolean
  /** Genera avisos cuando aparece documentación Markdown nueva. */
  docs: boolean
  /** Reservado para avisos de fallos de tests. */
  testFailures: boolean
}

export type NotificationSeverity = 'info' | 'warning' | 'error'

export interface NotificationData {
  path?: string
  name?: string
  [key: string]: unknown
}

export interface Notification {
  id: string
  type: string
  severity: NotificationSeverity
  title: string
  body?: string
  read: boolean
  createdAt: string
  data?: NotificationData
}

export interface NotificationsResponse {
  notifications: Notification[]
  unreadCount: number
  total: number
}

export interface NotificationReadResponse {
  notification: Notification
}

export interface NotificationsReadAllResponse {
  updated: number
  unreadCount: number
}

export interface ConfigSaveResponse {
  success: boolean
  config: Config
  projectChanged?: boolean
  reset?: unknown
}

export interface ConfigValidateRequest {
  projectPath?: string
  playwrightCmd?: string
  pytestCmd?: string
}

export interface ConfigValidateResponse {
  valid: boolean
  reason?: string
}

export interface DetectEnvResponse {
  path: string | null
}

export interface BrowseResponse {
  path: string | null
  cancelled?: boolean
}

// ── Tests ────────────────────────────────────────────────────────────────
export type TestId = string

export interface TestTree {
  timestamp?: string | null
  files: Record<string, string[]>
  total: number
  projects: string[]
  descriptions?: Record<string, string>
  /** Mapa testId -> proyectos Playwright donde aparece (aditivo, sin romper IDs). */
  testProjects?: Record<string, string[]>
  errorFiles?: unknown
  [key: string]: unknown
}

export interface TestRunRequest {
  testIds: TestId[]
  profileName?: string
  envFile?: string
  useDocker?: boolean
  params?: Record<string, string>
  paramsByTest?: Record<string, Record<string, string>>
  project?: string
  grep?: string
  workers?: number | string
  waitForApps?: boolean
  requireApps?: boolean
  autoStart?: boolean
  [key: string]: unknown
}

export interface TestRunResponse {
  success?: boolean
  message?: string
  reportId?: string
  error?: string
  [key: string]: unknown
}

export interface TestStatusResponse {
  running: boolean
}

export interface TestFileResponse {
  content: string
  path: string
  size?: number
  mtime?: string
  [key: string]: unknown
}

// ── Documentación Markdown ───────────────────────────────────────────────
/** Origen de la documentación/reporte: configurado, autodetectado o generado. */
export type MarkdownSource =
  'configured' | 'autodetected' | 'playwright' | string

export interface MarkdownFile {
  name: string
  path: string
  relativePath: string
  size: number
  mtime: string
  mtimeMs?: number
  extension?: string
  origin?: string
  [key: string]: unknown
}

export type MarkdownDoc = MarkdownFile
export type MarkdownDocument = MarkdownFile

export interface MarkdownScanLimits {
  maxBytes?: number
  maxFiles?: number
  maxDepth?: number
  [key: string]: unknown
}

export interface MarkdownScanResult {
  source?: MarkdownSource
  rootSource?: MarkdownSource
  configured?: boolean
  docsPath?: string
  docsRoot?: string | null
  root?: string | null
  rootRelative?: string
  projectPathStatus?: string
  exists?: boolean
  readable?: boolean
  isDirectory?: boolean
  markdownCount?: number
  files?: MarkdownFile[]
  status?: string
  error?: string | null
  message?: string
  checkedAt?: string
  truncated?: boolean
  warnings?: string[]
  limits?: MarkdownScanLimits
  [key: string]: unknown
}

export type DocsListResponse = MarkdownScanResult
export type DocsScanResponse = MarkdownScanResult

export interface DocsContentResponse extends MarkdownFile {
  content: string
  encoding?: string
  source?: MarkdownSource
  rootSource?: MarkdownSource
  docsPath?: string
  docsRoot?: string | null
  rootRelative?: string
  status?: string
  [key: string]: unknown
}

export interface MarkdownReportDiagnostic {
  status?: string
  error?: string
  message?: string
  source?: MarkdownSource
  sourcePattern?: string
  checkedAt?: string
  [key: string]: unknown
}

export interface MarkdownReportAttachment {
  name?: string
  assetPath?: string
  path?: string
  mtime?: string | null
  mtimeMs?: number
  size?: number | null
  source?: MarkdownSource | null
  originalName?: string
  contentType?: string
  origin?: string
  sourcePattern?: string
  relativeSourcePath?: string
  createdAt?: string
  extension?: string
  encoding?: string
  sha256?: string
  [key: string]: unknown
}

export type MarkdownReport = MarkdownReportAttachment
export type ReportMarkdown = MarkdownReportAttachment

// ── Reports ──────────────────────────────────────────────────────────────
export interface ReportSummary {
  total: number
  passed: number
  failed: number
  errors?: number
  skipped?: number
  duration?: number
  previewImage?: string | null
  markdownReport?: MarkdownReportAttachment | null
  markdownReportPath?: string | null
  markdownReportName?: string | null
  markdownReportSize?: number | null
  markdownReportMtime?: string | null
  markdownReportSource?: MarkdownSource | null
  [key: string]: unknown
}

export interface ReportListItem {
  id: string
  timestamp?: string
  summary: ReportSummary
  markdownReport?: MarkdownReportAttachment | null
  markdownReportPath?: string | null
  markdownReportName?: string | null
  markdownReportSize?: number | null
  markdownReportMtime?: string | null
  markdownReportSource?: MarkdownSource | null
  markdownReportStatus?: string | null
  markdownReportError?: string | null
  markdownReportDiagnostic?: MarkdownReportDiagnostic | null
  [key: string]: unknown
}

export type EvidenceTestStatus = 'passed' | 'failed' | 'error'
export type EvidenceCaptureOrigin = 'capture' | 'failure-artifact'

/** Metadatos de trazabilidad compartidos por adjuntos e ítems de galería. */
export interface EvidenceMetadata {
  /** Proyecto de Playwright asociado a la evidencia. */
  project?: string | null
  status?: EvidenceTestStatus | null
  evidenceSource?: EvidenceCaptureOrigin | null
  captureName?: string | null
  /** Paso lógico dentro del test, derivado de `captureName` cuando la API no lo envía. */
  step?: string | null
  width?: number | null
  height?: number | null
}

export interface ReportAttachment extends EvidenceMetadata {
  name?: string
  contentType?: string
  path?: string
  assetPath?: string
  source?: EvidenceSource
  [key: string]: unknown
}

export interface ReportTestResult {
  id: string
  status: 'passed' | 'failed' | 'error' | 'skipped' | string
  duration?: number
  output?: string
  errorMsg?: string
  attachments?: ReportAttachment[]
  /** Capturas declaradas por el test mediante anotaciones `expected-screenshot`. */
  expectedScreenshots?: string[]
  project?: string
  [key: string]: unknown
}

export interface EvidenceIntegrityIssue {
  type: 'missing-screenshot' | 'invalid-image'
  testId?: string | null
  name?: string
  message?: string
  [key: string]: unknown
}

export interface EvidenceIntegrity {
  issues?: EvidenceIntegrityIssue[]
  missingScreenshots?: Array<{ testId?: string | null; name?: string }>
  invalidImages?: Array<{
    testId?: string | null
    name?: string
    message?: string
  }>
  [key: string]: unknown
}

export interface ReportDetail {
  id?: string
  timestamp?: string
  summary: ReportSummary
  tests: ReportTestResult[]
  integrity?: EvidenceIntegrity
  /** Variables RUNLAB_SCREENSHOT_* efectivas de la corrida. */
  evidenceEnv?: Record<string, string>
  markdownReport?: MarkdownReportAttachment | null
  markdownReportPath?: string | null
  markdownReportName?: string | null
  markdownReportSize?: number | null
  markdownReportMtime?: string | null
  markdownReportSource?: MarkdownSource | null
  markdownReportStatus?: string | null
  markdownReportError?: string | null
  markdownReportDiagnostic?: MarkdownReportDiagnostic | null
  [key: string]: unknown
}

export interface ReportsAnalytics {
  totalRuns: number
  totalExecutions: number
  totalPassed: number
  totalFailed: number
  passRate: number
  avgDuration: number
  totalAvailable: number | null
  uniqueExecuted: number
  uniquePassed: number
  uniqueFailed: number
  neverExecuted: number | null
  byFile: Array<Record<string, unknown>>
  timeline: Array<Record<string, unknown>>
  [key: string]: unknown
}

// ── Report PDF export (contrato C3a esperado) ───────────────────────────
export type ReportRunExportSectionId =
  'cover' | 'summary' | 'tests' | 'evidence' | 'footer'

export type ReportAnalyticsExportSectionId =
  'cover' | 'kpis' | 'trend' | 'byFile' | 'recentRuns' | 'footer'

export interface ReportExportProfile {
  id?: string
  name?: string
  [key: string]: unknown
}

export interface ReportExportAttachment extends EvidenceMetadata {
  name?: string
  contentType?: string
  path?: string
  assetPath?: string
  assetUrl?: string
  kind?: 'image' | 'other' | string
  source?: EvidenceSource
  [key: string]: unknown
}

export interface ReportExportTest {
  id: string
  status: 'passed' | 'failed' | 'error' | 'skipped' | string
  duration?: number
  output?: string
  errorMsg?: string
  attachments?: ReportExportAttachment[]
  project?: string
  [key: string]: unknown
}

export interface ReportRunExportPayload {
  type: 'run' | string
  generatedAt?: string
  profile?: ReportExportProfile
  report: {
    id: string
    timestamp?: string
    [key: string]: unknown
  }
  summary: ReportSummary
  tests: ReportExportTest[]
  sections?: ReportRunExportSectionId[]
  source?: string
  [key: string]: unknown
}

export interface ReportAnalyticsTimelinePoint {
  timestamp?: string
  label?: string
  passed?: number
  failed?: number
  errors?: number
  skipped?: number
  total?: number
  duration?: number
  [key: string]: unknown
}

export interface ReportAnalyticsByFileRow {
  file?: string
  name?: string
  total?: number
  passed?: number
  failed?: number
  errors?: number
  skipped?: number
  passRate?: number
  duration?: number
  [key: string]: unknown
}

export interface ReportAnalyticsRecentRun {
  id: string
  timestamp?: string
  summary?: ReportSummary
  status?: string
  [key: string]: unknown
}

export interface ReportAnalyticsExportPayload {
  type: 'analytics' | string
  generatedAt?: string
  profile?: ReportExportProfile
  summary: ReportsAnalytics
  timeline?: ReportAnalyticsTimelinePoint[]
  byFile?: ReportAnalyticsByFileRow[]
  recentRuns?: ReportAnalyticsRecentRun[]
  sections?: ReportAnalyticsExportSectionId[]
  source?: string
  [key: string]: unknown
}

export type ReportPdfExportOptions<T extends string = string> = {
  sections?: T[]
}

// ── Env / variables ──────────────────────────────────────────────────────
export interface EnvVar {
  key?: string
  value?: string
  isComment?: boolean
  comment?: string
  [key: string]: unknown
}

export interface EnvFilesResponse {
  files: string[]
}

export interface EnvResponse {
  vars: EnvVar[]
  path: string
}

// ── Schedules ────────────────────────────────────────────────────────────
export interface Schedule {
  id: string
  name?: string
  time?: string
  enabled?: boolean
  days?: number[]
  testIds?: string[]
  repeat?: number
  useDocker?: boolean
  project?: string
  grep?: string
  workers?: number | string
  waitForApps?: boolean
  requireApps?: boolean
  autoStart?: boolean
  params?: Record<string, string>
  paramsByTest?: Record<string, Record<string, string>>
  lastRun?: string | null
  nextRun?: string | null
  createdAt?: string
  [key: string]: unknown
}

export interface SchedulesResponse {
  schedules: Schedule[]
}

export interface ScheduleResponse {
  schedule: Schedule
}

// ── Docker ───────────────────────────────────────────────────────────────
export interface DockerStatus {
  running?: boolean
  projectPath?: string
  gridUp?: unknown
  projectUp?: unknown
  hasReport?: boolean
  workstationId?: string
  transport?: 'agent' | 'local'
  [key: string]: unknown
}

export interface DockerAgentsResponse {
  agents: Array<{ agentId: string; label?: string; connectedAt?: string }>
  transport?: 'agent' | 'local'
}

export interface DockerCheckResponse {
  installed?: boolean
  running?: boolean
  ready?: boolean
  error?: string
  [key: string]: unknown
}

// ── Automation / entorno ─────────────────────────────────────────────────
export interface AutomationStatus {
  installing: boolean
  pulling: boolean
  envBusy: boolean
  [key: string]: unknown
}

export interface AutomationConfig {
  repoUrl: string
  installPath: string
  [key: string]: unknown
}

export interface AutomationCheckResponse {
  git?: { ok: boolean; error?: string }
  python?: { ok: boolean; error?: string }
  venv?: { ok: boolean; error?: string }
  [key: string]: unknown
}

export interface AutomationInstallStatus {
  checked: boolean
  repoCloned?: boolean
  venvCreated?: boolean
  depsInstalled?: boolean
  hasRequirements?: boolean
  fullyInstalled?: boolean
  [key: string]: unknown
}

// ── Features / flags ─────────────────────────────────────────────────────
export interface FeatureFlags {
  [key: string]: boolean | unknown
}

// ── Errores (evidencia) ──────────────────────────────────────────────────
export type EvidenceKind = 'image' | 'video' | 'trace' | 'context' | 'other'
export type EvidenceSource = 'folder' | 'report'

export interface EvidenceItem extends EvidenceMetadata {
  id: string
  name: string
  displayName?: string
  kind: EvidenceKind
  source: EvidenceSource
  mtime?: number
  timestamp?: string | null
  size?: number | null
  reportId?: string | null
  reportTimestamp?: string | null
  testId?: string | null
  status?: EvidenceTestStatus | null
  assetPath?: string | null
  contentType?: string | null
  url: string
  downloadUrl?: string
  [key: string]: unknown
}

/** @deprecated usar EvidenceItem */
export interface ErrorImage {
  name: string
  mtime: number
  size: number
  [key: string]: unknown
}

export interface ErrorImagesResponse {
  configured: boolean
  folder: string
  folderMissing?: boolean
  /** Compatibilidad (imágenes de carpeta) */
  images?: ErrorImage[]
  items?: EvidenceItem[]
  counts?: { total: number; folder: number; reports: number }
  error?: string
  /** @deprecated usar folderMissing */
  missing?: boolean
}

// ── Txt data ─────────────────────────────────────────────────────────────
export interface TxtData {
  configured: boolean
  folder?: string
  columns?: string[]
  rows?: Array<Record<string, unknown>>
  files?: string[]
  fileCount?: number
  error?: string
  [key: string]: unknown
}

// ── Json data ────────────────────────────────────────────────────────────
export interface JsonDataTreeItem {
  folder: string
  files: string[]
}

export interface JsonDataTreeResponse {
  configured: boolean
  base: string
  tree: JsonDataTreeItem[]
  error?: string
}

export interface JsonDataFileResponse {
  data: unknown
  path: string
}

export type JsonData = JsonDataFileResponse

// ── System update ────────────────────────────────────────────────────────
export interface SystemUpdateRepoStatus {
  key?: string
  label?: string
  dir?: string
  ok?: boolean
  branch?: string
  behind?: number
  ahead?: number
  dirty?: number
  head?: string
  error?: string
  updated?: boolean
  installed?: boolean
  [key: string]: unknown
}

export type SystemDeploymentMode = 'git' | 'image' | 'mixed'
export type SystemDeploymentEnvironment = 'development' | 'production'

export interface SystemDeploymentRepo {
  key?: string
  label?: string
  dir?: string
  /** false cuando el servicio corre sin checkout git (imagen Docker). */
  git?: boolean
  [key: string]: unknown
}

export interface SystemDeployment {
  mode: SystemDeploymentMode
  environment: SystemDeploymentEnvironment
  canUpdate: boolean
  reason?: string
  updateCommand?: string
  forced?: boolean
  allowSelfUpdate?: boolean
  gitRepos?: number
  totalRepos?: number
  repos?: SystemDeploymentRepo[]
  [key: string]: unknown
}

export interface SystemUpdate {
  repos?: SystemUpdateRepoStatus[]
  enabled?: boolean
  deployment?: SystemDeployment
  success?: boolean
  results?: SystemUpdateRepoStatus[]
  error?: string
  disabled?: boolean
  [key: string]: unknown
}

export interface SystemUpdateLogEntry {
  id?: string
  at: number
  message: string
  type?: string
  [key: string]: unknown
}

export interface SystemUpdateLogResponse {
  entries: SystemUpdateLogEntry[]
  total?: number
  available?: boolean
}

export interface SystemUpdateLogClearResponse {
  success: boolean
  cleared: number
}

// ── Configuración central del stack / runtime ────────────────────────────
export interface PublicConfig {
  apiBaseUrl: string
  socketUrl?: string
  configVersion: number
}

export type StackSecretOperation = 'keep' | 'set' | 'clear'

export interface StackSecretInput {
  operation?: StackSecretOperation
  value?: string
}

export interface StackConfigSavePayload {
  values?: Record<string, string>
  secrets?: Record<string, StackSecretInput>
}

export interface StackPendingApply {
  key: string
  service: string
  command: string
}

export interface StackConfigResponse {
  values: Record<string, string | null>
  secrets: Record<string, { configured: boolean }>
  pendingApply: StackPendingApply[]
  configVersion: number
}

// ── Health / readiness ────────────────────────────────────────────────────
export type HealthStatus = 'ok' | 'degraded' | 'unhealthy'
export type HealthBadgeStatus = HealthStatus | 'offline'
export type HealthCheckStatus = HealthStatus | 'not_configured'

export interface HealthCheck {
  id: string
  status: HealthCheckStatus
  message?: string
}

export interface HealthLiveness {
  status: 'ok'
  uptimeSeconds: number
  version: string
}

export interface HealthDetail {
  status: HealthStatus
  uptimeSeconds: number
  checks: {
    critical: HealthCheck[]
    informational: HealthCheck[]
  }
  failedChecks: string[]
}

/** Muestra en memoria de respuestas de salud ya recibidas; no llega de la API. */
export interface HealthHistoryPoint {
  at: number
  uptimeSeconds: number
  okPercentage: number
}

// ── Payloads Socket.io (todos con profileId salvo profiles:status global) ─
export interface SocketProfilePayload {
  profileId: string
  [key: string]: unknown
}

/** `runtime:apps-status`: el mismo snapshot que GET /api/runtime/apps/status. */
export type RuntimeAppsStatusPayload = RuntimeAppsSnapshot

export interface ExecutionStartedPayload extends SocketProfilePayload {
  total: number
  /** Proyecto de Playwright efectivo en la corrida. */
  project?: string | null
}

export interface ExecutionCompletedPayload extends SocketProfilePayload {
  reportId: string
  summary: ReportSummary
}

export interface ExecutionAbortedPayload extends SocketProfilePayload {
  reportId: string
  completed: number
  total: number
  summary: ReportSummary
}

export interface ExecutionPreparingPayload extends SocketProfilePayload {
  message: string
}

export interface ExecutionPrepareFailedPayload extends SocketProfilePayload {
  error: string
}

export interface TestStartedPayload extends SocketProfilePayload {
  id: string
  /** Proyecto de Playwright; el `id` permanece sin sufijo. */
  project?: string | null
  index?: number
  total?: number
}

export interface TestCompletedPayload extends SocketProfilePayload {
  id: string
  /** Proyecto de Playwright; el `id` permanece sin sufijo. */
  project?: string | null
  status: string
  duration?: number
  output?: string
  errorMsg?: string
  attachments?: Array<Record<string, unknown>>
}

export interface TestOutputPayload extends SocketProfilePayload {
  id: string
  /** Proyecto de Playwright; el `id` permanece sin sufijo. */
  project?: string | null
  line: string
}

export interface ExecutionWarningPayload extends SocketProfilePayload {
  message: string
  discarded?: Array<{ path?: string; reason?: string }>
}

export interface ProgressPayload extends SocketProfilePayload {
  current: number
  total: number
  percentage: number
}

export interface DockerLogPayload extends SocketProfilePayload {
  message: string
  type?: 'info' | 'error' | 'success' | string
}

export interface DockerStartedPayload extends SocketProfilePayload {
  action?: string
}

export interface DockerExitPayload extends SocketProfilePayload {
  action?: string
  code?: number
  error?: string
}

export interface AutomationProgressPayload extends SocketProfilePayload {
  percent: number
  label: string
  step?: string
}

export interface AutomationLogPayload extends SocketProfilePayload {
  message: string
  type?: 'info' | 'error' | 'success' | string
}

export interface AutomationDonePayload extends SocketProfilePayload {
  projectPath?: string
  pytestCmd?: string
}

export interface AutomationFailedPayload extends SocketProfilePayload {
  error: string
}

export interface EnvProgressPayload extends SocketProfilePayload {
  percent?: number
  label?: string
}

export interface EnvLogPayload extends SocketProfilePayload {
  message: string
  type?: 'info' | 'error' | 'success' | string
}

export interface EnvVenvDonePayload extends SocketProfilePayload {
  exists?: boolean
}

export interface EnvDepsDonePayload extends SocketProfilePayload {
  skipped?: boolean
}

export interface EnvFailedPayload extends SocketProfilePayload {
  error: string
}

export interface ScheduleRunPayload extends SocketProfilePayload {
  id: string
  name?: string
  total?: number
}

export interface ScheduleLogPayload extends SocketProfilePayload {
  message: string
  type?: 'info' | 'error' | 'success' | string
  ts?: number
}

export type ProfilesStatusPayload = ProfilesStatusItem[]

export interface SystemUpdateEventPayload {
  message: string
  type?: 'info' | 'error' | 'success' | string
  at?: number
  [key: string]: unknown
}

export interface DeploymentView {
  mode: SystemDeploymentMode | 'unknown'
  badgeLabel: string
  badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline'
  summary: string
  hint?: string
  updateCommand?: string
  canUpdate: boolean
}

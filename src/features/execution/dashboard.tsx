import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { LayoutDashboard, Workflow } from 'lucide-react'
import { useProfileStore } from '@/stores/profileStore'
import { featuresApi, reportsApi } from '@/lib/api'
import type { ReportListItem, ReportTestResult } from '@/types/contract'
import { baseResultId, resultKey, type ExecutionTestResult } from './execution-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Header } from '@/components/layout/header'
import { HeaderTools } from '@/components/layout/header-tools'
import { Main } from '@/components/layout/main'
import {
  SectionGroup,
  SectionItem,
} from '@/components/motion/section-transition'
import { ProfileHeaderBadge } from '@/components/profile-header-badge'
import { ExecutionConsole } from './components/execution-console'
import { LastRunCard } from './components/last-run-card'
import { ProjectContextCard } from './components/project-context-card'
import { ResultsTable } from './components/results-table'
import { useExecution } from './use-execution'

export function ExecutionDashboard() {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const activeProfile = useProfileStore((s) =>
    s.profiles.find((profile) => profile.id === activeProfileId)
  )

  return (
    <ExecutionDashboardView
      key={activeProfileId ?? 'none'}
      profileId={activeProfileId}
      profileName={activeProfile?.name}
    />
  )
}

function ExecutionDashboardView({
  profileId,
  profileName,
}: {
  profileId: string | null
  profileName?: string
}) {
  const execution = useExecution()
  const featuresQuery = useQuery({
    queryKey: ['features', profileId],
    queryFn: () => featuresApi.get(),
    staleTime: 60_000,
    retry: false,
  })
  const reportsEnabled = featuresQuery.data?.reports !== false
  const featuresError =
    featuresQuery.error instanceof Error ? featuresQuery.error.message : null
  const latestReportQuery = useQuery({
    queryKey: ['reports', profileId, 'execution-dashboard', 'latest'],
    queryFn: async (): Promise<ReportListItem | null> => {
      const reports = await reportsApi.list()
      const latest = reports[0] ?? null
      if (!latest) return null
      try {
        const detail = await reportsApi.get(latest.id)
        return {
          ...latest,
          ...detail,
          id: detail.id ?? latest.id,
          timestamp: detail.timestamp ?? latest.timestamp,
          summary: detail.summary ?? latest.summary,
        }
      } catch {
        return latest
      }
    },
    enabled: !!profileId && reportsEnabled,
    retry: false,
  })
  const lastStoredRun = latestReportQuery.data ?? null
  const executionHasRun = !!execution.reportId
  const lastRunReportId =
    execution.reportId ?? (execution.running ? null : (lastStoredRun?.id ?? null))
  const lastRunSummary =
    execution.summary ?? (executionHasRun ? null : (lastStoredRun?.summary ?? null))
  const lastRunTimestamp =
    execution.reportTimestamp ?? (executionHasRun ? null : (lastStoredRun?.timestamp ?? null))
  const lastRunTotal = lastRunSummary?.total ?? 0
  const lastRunProgress = execution.reportId
    ? execution.progress
    : { current: lastRunTotal, total: lastRunTotal, percentage: lastRunTotal ? 100 : 0 }
  const lastStoredTests =
    (lastStoredRun as { tests?: ReportTestResult[] } | null)?.tests ?? []
  const lastStoredRunResults: Record<string, ExecutionTestResult> = {}
  for (const test of lastStoredTests) {
    const key = resultKey(test.id, test.project)
    lastStoredRunResults[key] = {
      id: key,
      baseId: baseResultId(test.id, test.project),
      ...(test.project ? { project: test.project } : {}),
      status: test.status,
      duration: test.duration,
      output: test.output,
      errorMsg: test.errorMsg,
      attachments: test.attachments as Array<Record<string, unknown>> | undefined,
    }
  }
  const lastRunResults =
    Object.keys(execution.results).length > 0 ? execution.results : lastStoredRunResults
  return (
    <>
      <Header fixed>
        <div className='flex flex-1 items-center justify-between gap-3'>
          <div className='flex items-center gap-2'>
            <LayoutDashboard className='size-5 text-muted-foreground' />
            <div>
              <h1 className='text-xl font-semibold tracking-tight'>
                Dashboard
              </h1>
              <p className='text-sm text-muted-foreground'>
                Consola de ejecución en vivo
              </p>
            </div>
          </div>
          <div className='ms-auto flex items-center gap-2'>
            <ProfileHeaderBadge profileName={profileName} />
            {execution.running && <Badge>En ejecución</Badge>}
            <HeaderTools />
          </div>
        </div>
      </Header>
      <Main>
        <SectionGroup className='space-y-4'>
          <SectionItem className='flex flex-col gap-3 rounded-lg border border-dashed bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between'>
            <div className='flex items-center gap-2 text-sm text-muted-foreground'>
              <Workflow className='size-4 text-primary' />
              <span>
                Consulta la guía visual de cómo funciona la ejecución en tiempo
                real.
              </span>
            </div>
            <Button variant='outline' size='sm' asChild>
              <Link to='/live-flow'>Ver flujo en vivo</Link>
            </Button>
          </SectionItem>
          <SectionItem>
            <ProjectContextCard
              profileId={profileId}
              lastRunOptions={execution.lastRunOptions}
              compact
            />
          </SectionItem>
          <SectionItem>
            <LastRunCard
              reportId={lastRunReportId}
              timestamp={lastRunTimestamp}
              summary={lastRunSummary}
              progress={lastRunProgress}
              status={execution.lastRunStatus}
              reportsEnabled={reportsEnabled}
              featuresError={featuresError}
              profileName={profileName}
            />
          </SectionItem>
          <SectionItem>
            <ExecutionConsole
              logs={execution.logs}
              progress={execution.progress}
              running={execution.running}
              summary={execution.summary}
              summaryPartial={execution.summaryPartial}
              passRate={execution.passRate}
              loading={execution.loading}
              error={execution.error}
              onRetry={execution.refresh}
              onClear={execution.clearLogs}
            />
          </SectionItem>
          <SectionItem>
            <ResultsTable
              results={lastRunResults}
              reportId={lastRunReportId}
              loading={execution.loading}
              error={execution.error}
              onRetry={execution.refresh}
            />
          </SectionItem>
        </SectionGroup>
      </Main>
    </>
  )
}

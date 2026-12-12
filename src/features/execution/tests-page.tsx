import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FlaskConical } from 'lucide-react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { envApi, profilesApi } from '@/lib/api'
import { useProfileStore } from '@/stores/profileStore'
import { popIn } from '@/lib/motion'
import { Badge } from '@/components/ui/badge'
import { Header } from '@/components/layout/header'
import { HeaderTools } from '@/components/layout/header-tools'
import { Main } from '@/components/layout/main'
import {
  SectionGroup,
  SectionItem,
} from '@/components/motion/section-transition'
import { ProfileHeaderBadge } from '@/components/profile-header-badge'
import { ExecutionConsole } from './components/execution-console'
import { contextFrom, useProjectConfig } from './components/project-context'
import { ProjectContextCard } from './components/project-context-card'
import { ResultsTable } from './components/results-table'
import { RunControls } from './components/run-controls'
import {
  buildRunOptions,
  DEFAULT_RUN_FORM,
  resolveRunProject,
  type RunFormValues,
} from './components/run-form'
import { TestExplorer } from './components/test-explorer'
import { TestFileDialog } from './components/test-file-dialog'
import { useExecution } from './use-execution'

export function TestsPage() {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const activeProfile = useProfileStore((s) =>
    s.profiles.find((profile) => profile.id === activeProfileId)
  )

  return (
    <TestsPageView
      key={activeProfileId ?? 'none'}
      profileId={activeProfileId}
      profileName={activeProfile?.name}
    />
  )
}

function TestsPageView({
  profileId,
  profileName,
}: {
  profileId: string | null
  profileName?: string
}) {
  const execution = useExecution()
  const [fileToView, setFileToView] = useState<string | null>(null)
  const [catalogProjectFilter, setCatalogProjectFilter] = useState('all')
  const [runForm, setRunForm] = useState<RunFormValues>(DEFAULT_RUN_FORM)
  const configQuery = useProjectConfig(profileId)
  const context = contextFrom(configQuery.data, null)
  const reducedMotion = useReducedMotion()
  const preferredProject =
    catalogProjectFilter !== 'all' ? catalogProjectFilter : undefined
  const projectValue = resolveRunProject(
    execution.tree?.projects ?? [],
    preferredProject
  )

  // Mismas claves que RunControls: React Query deduplica, no hay doble petición.
  const envFilesQuery = useQuery({
    queryKey: ['env', profileId, 'files'],
    queryFn: () => envApi.files(),
    enabled: !!profileId,
    staleTime: 30_000,
    retry: false,
  })
  const savedEnvsQuery = useQuery({
    queryKey: ['env', profileId, 'saved'],
    queryFn: () => profilesApi.list(),
    enabled: !!profileId,
    staleTime: 30_000,
    retry: false,
  })
  const envFiles = envFilesQuery.data?.files ?? []
  const savedNames = Object.keys(savedEnvsQuery.data ?? {})
  const resolvedEnvFile =
    runForm.envSource === 'file'
      ? runForm.envFile && envFiles.includes(runForm.envFile)
        ? runForm.envFile
        : (envFiles[0] ?? '')
      : ''
  const resolvedProfileName =
    runForm.envSource === 'saved'
      ? runForm.profileName && savedNames.includes(runForm.profileName)
        ? runForm.profileName
        : (savedNames[0] ?? '')
      : ''

  function buildOptionsFor(testIds: string[]) {
    return buildRunOptions({
      values: runForm,
      testIds,
      projectValue,
      resolvedEnvFile,
      resolvedProfileName,
      parseParams: execution.parseParams,
    })
  }

  function handleRunTest(id: string) {
    const projectsForTest = execution.tree?.testProjects?.[id]
    if (
      projectsForTest?.length &&
      projectValue &&
      !projectsForTest.includes(projectValue)
    ) {
      toast.error(
        `Este test pertenece a ${projectsForTest.join(', ')}, no al proyecto vigente (${projectValue})`
      )
      return
    }
    execution.run(buildOptionsFor([id]))
  }

  function handleViewFile() {
    const filesFromSelection = Array.from(
      new Set(execution.selected.map((id) => id.split('::')[0]).filter(Boolean))
    )
    setFileToView(filesFromSelection.length === 1 ? filesFromSelection[0] : '')
  }

  return (
    <>
      <Header fixed>
        <div className='flex flex-1 items-center justify-between gap-3'>
          <div className='flex items-center gap-2'>
            <FlaskConical className='size-5 text-muted-foreground' />
            <div>
              <h1 className='text-xl font-semibold tracking-tight'>Tests</h1>
              <p className='text-sm text-muted-foreground'>
                Explorador de specs y configuración de corrida
              </p>
            </div>
          </div>
          <div className='ms-auto flex flex-wrap items-center gap-2'>
            <ProfileHeaderBadge profileName={profileName} />
            <AnimatePresence>
              {execution.running && (
                <m.span
                  key='running-badge'
                  variants={reducedMotion ? undefined : popIn}
                  initial={reducedMotion ? false : 'hidden'}
                  animate='show'
                >
                  <Badge>En ejecución</Badge>
                </m.span>
              )}
            </AnimatePresence>
            <HeaderTools />
          </div>
        </div>
      </Header>
      <Main>
        <SectionGroup>
          <SectionItem>
            <ProjectContextCard
              profileId={profileId}
              tree={execution.tree}
              onViewFile={handleViewFile}
            />
          </SectionItem>
          <SectionItem className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]'>
            <TestExplorer
              tree={execution.tree}
              loading={execution.loading}
              error={execution.error}
              selected={execution.selected}
              onToggleTest={execution.toggleTest}
              onToggleFile={execution.toggleFile}
              onClear={execution.clearSelection}
              onRefresh={execution.refresh}
              projectConfigured={context.configured}
              collecting={execution.collecting}
              projectFilter={catalogProjectFilter}
              onProjectFilterChange={setCatalogProjectFilter}
              onRunTest={handleRunTest}
              running={execution.running}
            />
            <RunControls
              tree={execution.tree}
              selected={execution.selected}
              running={execution.running}
              runPending={execution.runPending}
              abortPending={execution.abortPending}
              onRun={execution.run}
              onAbort={execution.abort}
              parseParams={execution.parseParams}
              preferredProject={preferredProject}
              value={runForm}
              onChange={setRunForm}
            />
          </SectionItem>
          <SectionItem className='mt-4 space-y-4'>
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
            <ResultsTable
              results={execution.results}
              reportId={execution.reportId}
              loading={execution.loading}
              error={execution.error}
              onRetry={execution.refresh}
            />
          </SectionItem>
        </SectionGroup>
      </Main>
      <TestFileDialog
        file={fileToView}
        onOpenChange={(open) => {
          if (!open) setFileToView(null)
        }}
      />
    </>
  )
}

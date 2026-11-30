import { useState } from 'react'
import { RefreshCw, Variable } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useProfileStore } from '@/stores/profileStore'
import { testsApi } from '@/lib/api'
import { useRuntimeApps } from '@/hooks/use-runtime-apps'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Header } from '@/components/layout/header'
import { HeaderTools } from '@/components/layout/header-tools'
import { Main } from '@/components/layout/main'
import {
  SectionGroup,
  SectionItem,
} from '@/components/motion/section-transition'
import { ProfileHeaderBadge } from '@/components/profile-header-badge'
import { EnvFilePanel } from './components/env-file-panel'
import { RuntimeAppsPanel } from './components/runtime-apps-panel'
import { SavedEntornosPanel } from './components/saved-entornos-panel'
import { useEnvironment } from './use-environment'

export function EnvironmentPage() {
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const activeProfile = useProfileStore((s) =>
    s.profiles.find((profile) => profile.id === activeProfileId)
  )

  return (
    <EnvironmentPageView
      key={activeProfileId ?? 'none'}
      profileId={activeProfileId}
      profileName={activeProfile?.name}
    />
  )
}

function EnvironmentPageView({
  profileId,
  profileName,
}: {
  profileId: string | null
  profileName?: string
}) {
  const env = useEnvironment()
  const runtime = useRuntimeApps(profileId)
  const [runtimeActionId, setRuntimeActionId] = useState<string | null>(null)
  const testsQuery = useQuery({
    queryKey: ['tests', profileId, 'cached'],
    queryFn: () => testsApi.cached(),
    enabled: !!profileId,
    retry: false,
  })
  const playwrightProjects = testsQuery.data?.projects ?? []

  return (
    <>
      <Header fixed>
        <div className='flex flex-1 items-center justify-between gap-3'>
          <div className='flex items-center gap-2'>
            <Variable className='size-5 text-muted-foreground' />
            <div>
              <h1 className='text-xl font-semibold tracking-tight'>Entornos</h1>
              <p className='text-sm text-muted-foreground'>
                Variables de entorno y configuraciones guardadas por perfil
              </p>
            </div>
          </div>
          <div className='ms-auto flex items-center gap-2'>
            <ProfileHeaderBadge profileName={profileName} />
            <Button
              size='sm'
              variant='outline'
              onClick={env.refresh}
              disabled={env.filesLoading || env.savedLoading}
            >
              <RefreshCw
                className={
                  env.filesLoading || env.savedLoading
                    ? 'size-4 animate-spin'
                    : 'size-4'
                }
              />
              Actualizar
            </Button>
            <HeaderTools />
          </div>
        </div>
      </Header>
      <Main>
        <SectionGroup className='space-y-4'>
          <SectionItem>
            <Card>
              <CardContent className='space-y-2 p-4'>
                <h2 className='text-sm font-medium'>Proyecto(s) especificado(s)</h2>
                {playwrightProjects.length > 0 ? (
                  <ul className='flex flex-wrap gap-2 text-sm'>
                    {playwrightProjects.map((project) => (
                      <li
                        key={project}
                        className='rounded-md border px-2 py-1 font-mono text-xs'
                      >
                        {project}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className='text-sm text-muted-foreground'>
                    No hay proyectos Playwright en el catálogo. Actualiza el
                    catálogo en Tests.
                  </p>
                )}
              </CardContent>
            </Card>
          </SectionItem>
          <SectionItem>
            <RuntimeAppsPanel
              snapshot={runtime.snapshot}
              isLoading={runtime.isLoading}
              checking={runtime.check.isPending}
              actionId={runtimeActionId}
              onCheck={(id) => void runtime.check.mutateAsync(id)}
              onStart={(id) => {
                setRuntimeActionId(id)
                void runtime.start.mutateAsync(id).finally(() => setRuntimeActionId(null))
              }}
              onStop={(id) => {
                setRuntimeActionId(id)
                void runtime.stop.mutateAsync(id).finally(() => setRuntimeActionId(null))
              }}
            />
          </SectionItem>
          {env.unavailable ? (
            <SectionItem>
              <Card>
                <CardContent className='p-6 text-sm text-muted-foreground'>
                  El módulo de variables/entornos no está disponible para el
                  perfil activo o el acceso fue rechazado. Verifica los feature
                  flags y la configuración.
                </CardContent>
              </Card>
            </SectionItem>
          ) : (
            <SectionItem>
              <Tabs defaultValue='files' className='space-y-4'>
                <TabsList>
                  <TabsTrigger value='files'>Archivos .env</TabsTrigger>
                  <TabsTrigger value='saved'>Entornos guardados</TabsTrigger>
                </TabsList>
                <TabsContent value='files'>
                  <EnvFilePanel
                    files={env.files}
                    selectedFile={env.selectedFile}
                    onSelectFile={env.selectFile}
                    vars={env.envData?.vars ?? []}
                    path={env.envData?.path}
                    loading={env.filesLoading || env.envLoading}
                    error={env.filesError ?? env.envError}
                    saving={env.savingEnv}
                    onSave={env.saveEnv}
                  />
                </TabsContent>
                <TabsContent value='saved'>
                  <SavedEntornosPanel
                    entornos={env.savedEntornos}
                    selectedName={env.selectedEnvName}
                    onSelectName={env.selectEnvName}
                    loading={env.savedLoading}
                    error={env.savedError}
                    saving={env.savingEntorno}
                    renaming={env.renamingEntorno}
                    deletingName={env.deletingEntorno}
                    onSave={env.saveEntorno}
                    onRename={env.renameEntorno}
                    onDelete={env.deleteEntorno}
                  />
                </TabsContent>
              </Tabs>
            </SectionItem>
          )}
        </SectionGroup>
      </Main>
    </>
  )
}

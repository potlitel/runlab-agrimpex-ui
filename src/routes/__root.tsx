import { type QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import { Toaster } from '@/components/ui/sonner'
import { NavigationProgress } from '@/components/navigation-progress'
import { GeneralError } from '@/features/errors/general-error'
import { NotFoundError } from '@/features/errors/not-found-error'
import { FirstStepsTour } from '@/features/onboarding/first-steps-tour'
import { TourProvider } from '@/features/onboarding/tour-provider'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: () => {
    return (
      <MotionConfig reducedMotion='user'>
        <LazyMotion features={domAnimation} strict>
          <TourProvider>
            <NavigationProgress />
            <Outlet />
            <Toaster duration={5000} />
            <FirstStepsTour />
            {import.meta.env.MODE === 'development' && (
              <>
                <ReactQueryDevtools buttonPosition='bottom-left' />
                <TanStackRouterDevtools position='bottom-right' />
              </>
            )}
          </TourProvider>
        </LazyMotion>
      </MotionConfig>
    )
  },
  notFoundComponent: NotFoundError,
  errorComponent: GeneralError,
})

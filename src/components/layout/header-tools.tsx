import { Compass } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { HealthStatusBadge } from '@/components/health-status-badge'
import { NotificationBell } from '@/components/notification-bell'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { useTour } from '@/features/onboarding/tour-provider'

type HeaderToolsProps = {
  className?: string
  showSearch?: boolean
}

export function HeaderTools({
  className,
  showSearch = true,
}: HeaderToolsProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      {showSearch && <Search className='hidden sm:inline-flex' />}
      <HealthStatusBadge />
      <NotificationBell />
      <ThemeSwitch />
      <TourButton />
      <ConfigDrawer />
    </div>
  )
}

function TourButton() {
  const { seen, start } = useTour()
  return (
    <Button
      size='icon'
      variant='ghost'
      aria-label={seen ? 'Ver de nuevo los primeros pasos' : 'Primeros pasos'}
      onClick={start}
      className='rounded-full'
    >
      <Compass aria-hidden='true' />
    </Button>
  )
}

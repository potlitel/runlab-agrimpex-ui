import {
  AlertTriangle,
  Bell,
  Info,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useNotifications } from '@/features/notifications/use-notifications'
import { cn } from '@/lib/utils'
import type { Notification, NotificationSeverity } from '@/types/contract'

const SEVERITY_ICON: Record<NotificationSeverity, LucideIcon> = {
  info: Info,
  warning: AlertTriangle,
  error: XCircle,
}

const SEVERITY_CLASS: Record<NotificationSeverity, string> = {
  info: 'text-sky-600 dark:text-sky-400',
  warning: 'text-amber-600 dark:text-amber-400',
  error: 'text-destructive',
}

function formatRelative(value: string): string {
  const timestamp = Date.parse(value)
  if (Number.isNaN(timestamp)) return ''
  const minutes = Math.floor((Date.now() - timestamp) / 60000)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `hace ${days} d`
  return new Date(timestamp).toLocaleDateString('es')
}

export function NotificationBell({ className }: { className?: string }) {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    markRead,
    markAllRead,
    markingAllRead,
  } = useNotifications()

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size='icon'
          variant='ghost'
          className={cn('relative rounded-full', className)}
          aria-label={
            unreadCount > 0
              ? `Notificaciones (${unreadCount} sin leer)`
              : 'Notificaciones'
          }
        >
          <Bell aria-hidden='true' />
          {unreadCount > 0 && (
            <Badge
              variant='destructive'
              data-testid='notification-badge'
              className='absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full border-0 px-1 py-0 text-[10px] leading-none'
            >
              {badgeLabel}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 p-0'>
        <div className='flex items-center justify-between gap-2 border-b px-3 py-2'>
          <p className='text-sm font-medium'>Notificaciones</p>
          <Button
            size='sm'
            variant='ghost'
            className='h-7 px-2 text-xs'
            onClick={() => void markAllRead()}
            disabled={unreadCount === 0 || markingAllRead}
          >
            Marcar todas como leídas
          </Button>
        </div>
        <ScrollArea className='max-h-96'>
          {loading ? (
            <p className='px-3 py-6 text-center text-sm text-muted-foreground'>
              Cargando notificaciones…
            </p>
          ) : error ? (
            <p className='px-3 py-6 text-center text-sm text-destructive'>
              {error}
            </p>
          ) : notifications.length === 0 ? (
            <p
              data-testid='notifications-empty'
              className='px-3 py-6 text-center text-sm text-muted-foreground'
            >
              No hay notificaciones.
            </p>
          ) : (
            <ul className='divide-y'>
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <NotificationRow
                    notification={notification}
                    onSelect={() => {
                      if (!notification.read) void markRead(notification.id)
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

function NotificationRow({
  notification,
  onSelect,
}: {
  notification: Notification
  onSelect: () => void
}) {
  const Icon = SEVERITY_ICON[notification.severity] ?? Info
  return (
    <button
      type='button'
      onClick={onSelect}
      data-unread={notification.read ? undefined : 'true'}
      title={notification.body || notification.title}
      className={cn(
        'flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/60',
        !notification.read && 'bg-muted/50'
      )}
    >
      <Icon
        aria-hidden='true'
        className={cn(
          'mt-0.5 size-4 shrink-0',
          SEVERITY_CLASS[notification.severity] ?? SEVERITY_CLASS.info
        )}
      />
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-sm font-medium'>
          {notification.title}
        </span>
        {notification.body && (
          <span className='block truncate text-xs text-muted-foreground'>
            {notification.body}
          </span>
        )}
        <span className='block text-[11px] text-muted-foreground'>
          {formatRelative(notification.createdAt)}
        </span>
      </span>
    </button>
  )
}

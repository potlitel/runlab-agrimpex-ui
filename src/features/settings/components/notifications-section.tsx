import { Bell } from 'lucide-react'
import type { NotificationsConfig } from '@/types/contract'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

const DEFAULTS: NotificationsConfig = {
  enabled: false,
  docs: true,
  testFailures: true,
}

type Props = {
  value?: NotificationsConfig
  onChange: (next: NotificationsConfig) => void
}

export function NotificationsSection({ value, onChange }: Props) {
  const notifications = { ...DEFAULTS, ...(value ?? {}) }

  function set<K extends keyof NotificationsConfig>(
    key: K,
    checked: boolean
  ) {
    onChange({ ...notifications, [key]: checked })
  }

  return (
    <div className='space-y-3'>
      <div>
        <div className='flex items-center gap-2'>
          <Bell className='size-4 text-muted-foreground' />
          <p className='text-sm font-medium'>Notificaciones</p>
        </div>
        <p className='text-xs text-muted-foreground'>
          Alertas del perfil activo. El cambio se aplica al guardar la
          configuración.
        </p>
      </div>

      <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
        <div>
          <Label
            htmlFor='notifications-enabled'
            className='cursor-pointer font-medium'
          >
            Habilitar notificaciones
          </Label>
          <p className='text-xs text-muted-foreground'>
            Activa el centro de notificaciones para este perfil.
          </p>
        </div>
        <Switch
          id='notifications-enabled'
          checked={notifications.enabled}
          onCheckedChange={(checked) => set('enabled', checked)}
        />
      </div>

      <div className='grid gap-3 sm:grid-cols-2'>
        <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
          <div>
            <Label htmlFor='notifications-docs' className='cursor-pointer font-medium'>
              Documentación nueva
            </Label>
            <p className='text-xs text-muted-foreground'>
              Avisar cuando aparezcan archivos Markdown.
            </p>
          </div>
          <Switch
            id='notifications-docs'
            checked={notifications.docs}
            disabled={!notifications.enabled}
            onCheckedChange={(checked) => set('docs', checked)}
          />
        </div>

        <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
          <div>
            <Label
              htmlFor='notifications-test-failures'
              className='cursor-pointer font-medium'
            >
              Fallos de tests
            </Label>
            <p className='text-xs text-muted-foreground'>
              Reservado para avisos de ejecuciones fallidas.
            </p>
          </div>
          <Switch
            id='notifications-test-failures'
            checked={notifications.testFailures}
            disabled={!notifications.enabled}
            onCheckedChange={(checked) => set('testFailures', checked)}
          />
        </div>
      </div>
    </div>
  )
}

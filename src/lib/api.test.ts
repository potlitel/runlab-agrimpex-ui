import { describe, expect, it, vi } from 'vitest'
import { api, systemApi, testsApi } from './api'

describe('systemApi update log', () => {
  it('consulta el historial con el límite indicado', async () => {
    const originalGet = api.get
    const get = vi.fn(async () => ({ entries: [] }))
    api.get = get as unknown as typeof api.get
    try {
      await systemApi.updateLog(50)
      expect(get).toHaveBeenCalledWith('/system/update-log', {
        params: { limit: 50 },
      })
    } finally {
      api.get = originalGet
    }
  })

  it('limpia el historial enviando el token de actualización', async () => {
    const originalDelete = api.delete
    const remove = vi.fn(async () => ({ success: true, cleared: 2 }))
    api.delete = remove as unknown as typeof api.delete
    try {
      await systemApi.clearUpdateLog('secreto')
      expect(remove).toHaveBeenCalledWith('/system/update-log', {
        headers: { 'x-update-token': 'secreto' },
      })
    } finally {
      api.delete = originalDelete
    }
  })
})

describe('testsApi.run', () => {
  it('envía siempre el proyecto explícito en el body', async () => {
    const originalPost = api.post
    const post = vi.fn(async () => ({}))
    api.post = post as unknown as typeof api.post
    try {
      await testsApi.run(
        ['tests/a.spec.ts::uno'],
        'firefox',
        'uno',
        4,
        { useDocker: true, params: { ENV: 'QA' } }
      )

      expect(post).toHaveBeenCalledOnce()
      const [url, body] = post.mock.calls[0] as unknown as [string, Record<string, unknown>]
      expect(url).toBe('/tests/run')
      expect(body).toMatchObject({
        testIds: ['tests/a.spec.ts::uno'],
        project: 'firefox',
        grep: 'uno',
        workers: 4,
        useDocker: true,
        params: { ENV: 'QA' },
      })
    } finally {
      api.post = originalPost
    }
  })
})

describe('notificationsApi', () => {
  it('consulta las notificaciones del perfil', async () => {
    const originalGet = api.get
    const get = vi.fn(async () => ({ notifications: [], unreadCount: 0, total: 0 }))
    api.get = get as unknown as typeof api.get
    try {
      const { notificationsApi } = await import('./api')
      await notificationsApi.list()
      expect(get).toHaveBeenCalledWith('/notifications', { params: undefined })
    } finally {
      api.get = originalGet
    }
  })

  it('marca una notificación con PATCH y codifica el id', async () => {
    const originalPatch = api.patch
    const patch = vi.fn(async () => ({ notification: {} }))
    api.patch = patch as unknown as typeof api.patch
    try {
      const { notificationsApi } = await import('./api')
      await notificationsApi.markRead('id/con espacios')
      expect(patch).toHaveBeenCalledWith(
        '/notifications/id%2Fcon%20espacios/read',
        undefined,
        { params: undefined }
      )
    } finally {
      api.patch = originalPatch
    }
  })

  it('marca todas como leídas con POST', async () => {
    const originalPost = api.post
    const post = vi.fn(async () => ({ updated: 2, unreadCount: 0 }))
    api.post = post as unknown as typeof api.post
    try {
      const { notificationsApi } = await import('./api')
      await notificationsApi.markAllRead()
      expect(post).toHaveBeenCalledWith('/notifications/read-all', undefined, {
        params: undefined,
      })
    } finally {
      api.post = originalPost
    }
  })
})

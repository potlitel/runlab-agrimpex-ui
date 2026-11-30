import { describe, expect, it, vi } from 'vitest'
import { api, testsApi } from './api'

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

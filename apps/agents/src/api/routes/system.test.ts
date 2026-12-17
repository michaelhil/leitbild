import { afterEach, expect, test } from 'bun:test'
import { handleUnscopedAPI } from '../http-routes.ts'

const before = process.env.LEITBILD_SHARED_CHANGES
afterEach(() => { if (before === undefined) delete process.env.LEITBILD_SHARED_CHANGES; else process.env.LEITBILD_SHARED_CHANGES = before })

const info = async () => {
  const response = await handleUnscopedAPI(new Request('http://local/api/system/info'), '/api/system/info', {})
  return await response!.json() as { sharedChangesOpen?: boolean }
}

test('the system info tells every page whether it may change what is the same for everybody', async () => {
  delete process.env.LEITBILD_SHARED_CHANGES
  expect((await info()).sharedChangesOpen).toBe(false)
  process.env.LEITBILD_SHARED_CHANGES = '1'
  expect((await info()).sharedChangesOpen).toBe(true)
})

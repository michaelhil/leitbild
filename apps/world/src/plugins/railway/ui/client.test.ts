import { afterEach, expect, spyOn, test } from 'bun:test'
import type { SceneId } from '../../../core/model/index.ts'
import * as workspace from '../../../ui/workspace-context.ts'
import { orderRailway } from './client.ts'

const kept = new Map<string, string>(), had = globalThis.sessionStorage
afterEach(() => { globalThis.sessionStorage = had })
test('what the railway refuses is told as refused, with its reason, and never as done', async () => {
  globalThis.sessionStorage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) } } as Storage
  const here = spyOn(workspace, 'workspaceApiPath').mockImplementation(path => `http://here${path}`)
  const answers = [{ status: 200, body: { kind: 'command', result: { ok: true, commandId: 'c1' } } }, { status: 200, body: { kind: 'command', result: { ok: false, commandId: 'c2', reason: 'track 2 at Berg is taken by train 8101' } } }, { status: 500, body: { error: { code: 'x', message: 'The server fell over' } } }]
  const fetched = spyOn(globalThis, 'fetch').mockImplementation((async () => { const { status, body } = answers.shift()!; return Response.json(body, { status }) }) as unknown as typeof fetch)
  const order = (): Promise<string | undefined> => orderRailway('scene-1' as SceneId, 'route.set', { route: 'a>b' })
  try {
    expect(await order()).toBeUndefined()
    expect(await order()).toBe('Track 2 at Berg is taken by train 8101')
    expect(await order()).toContain('The server fell over')
  } finally { here.mockRestore(); fetched.mockRestore() }
})

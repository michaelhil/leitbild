import { afterEach, expect, spyOn, test } from 'bun:test'
import type { SceneId } from '../../../core/model/index.ts'
import * as workspace from '../../../ui/workspace-context.ts'
import { oneAtATime, orderRailway } from './client.ts'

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

test('one at a time: the newest wish is asked once after the one on its way, and its caller waits for that one', async () => {
  let wish = 0
  const asked: number[] = [], open: Array<() => void> = [], done: number[] = []
  const go = oneAtATime(async () => { asked.push(wish); await new Promise<void>(resolve => { open.push(resolve) }) })
  const say = (n: number): void => { wish = n; void go().then(() => { done.push(n) }) }
  say(1); say(2); say(3)
  expect(asked).toEqual([1])
  open.shift()!(); await Bun.sleep(1)
  expect([asked, done]).toEqual([[1, 3], [1]])
  open.shift()!(); await Bun.sleep(1)
  expect([asked, done]).toEqual([[1, 3], [1, 2, 3]])
  say(4)
  expect(asked).toEqual([1, 3, 4])
  open.shift()!()
})

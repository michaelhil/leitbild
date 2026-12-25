import { newWorkspaceId } from '@leitbild/contracts'
import { plugin } from 'bun'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile, compileModule } from 'svelte/compiler'
import { render } from 'svelte/server'
import { createSceneRealtimeManager, type RealtimeReadyMessage } from '../src/core/api/realtime.ts'
import type { SceneId } from '../src/core/model/index.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { begunAgainToShow, rememberDismissed } from '../src/ui/begun-again.ts'
import { parseSceneWebSocketMessage } from '../src/ui/scene-events.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

// A saved now that no longer fits this release goes, and the scene begins again (core/scenes/registry.ts). The person is
// told on the scene page's status line. The reset is published while the scene loads, before any page listens, so the
// realtime ready carries it: to a page that opens the scene, and to an open page whose connection comes back.
const reason = 'Begun again: what was saved no longer fits this release'

plugin({
  name: 'svelte',
  setup: build => {
    build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' }))
    build.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => ({
      contents: compileModule(new Bun.Transpiler({ loader: 'ts' }).transformSync(await Bun.file(path).text()), { filename: path, generate: 'server' }).js.code, loader: 'js',
    }))
  },
})

const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
let dataDir: string
beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'leitbild-begun-again-'))
  const kept = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) } } })
})
afterEach(async () => {
  if (saved) Object.defineProperty(globalThis, 'localStorage', saved)
  else Reflect.deleteProperty(globalThis, 'localStorage')
  await rm(dataDir, { recursive: true, force: true })
})

/** What a page that connects to the scene now is told, as the page reads it. */
const readyOf = (registry: SceneRegistry, id: SceneId) => {
  const told: RealtimeReadyMessage[] = []
  const realtime = createSceneRealtimeManager<object>({ registry, perspectiveOf: () => null, send: () => {}, sendReady: (_client, message) => { told.push(message) } })
  try { realtime.addClient(id, {}) } finally { realtime.stop() }
  const parsed = parseSceneWebSocketMessage(JSON.stringify(told.at(-1)))
  if (parsed?.type !== 'realtime.ready') throw new Error('expected a realtime ready message')
  return parsed
}

const statusLine = async (begunAgain: string | null): Promise<string> => {
  const { default: WorldStatusLine } = await import('../src/ui/WorldStatusLine.svelte')
  return render(WorldStatusLine, { props: { clock: undefined, execution: null, feedback: null, placementHint: '', connectionProblem: null, begunAgain, dismissBegunAgain: () => {} } as never }).body
}

test('a scene that began again by itself says so until dismissed; a new one, and a reset a person asked for, say nothing', async () => {
  const workspaceId = newWorkspaceId()
  const open = (): SceneRegistry => createSceneRegistry({ dataDir, workspaceId, sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(), runtimeAdapters: createTestPluginRuntimeAdapters() })
  const shown = (registry: SceneRegistry, id: SceneId) => begunAgainToShow(id, readyOf(registry, id).begunAgain)
  const snapshotOf = (id: SceneId): string => join(dataDir, 'workspaces', workspaceId, 'world', 'scenes', id, 'now', 'snapshot.json')

  const before = open()
  const { id } = await before.create({ preparedId: 'test-response' })
  expect(shown(before, id)).toBeNull()
  await before.close(id)

  await writeFile(snapshotOf(id), '{')
  const after = open()
  await after.load(id)
  const notice = shown(after, id)
  expect(notice?.reason).toBe(reason)
  const line = await statusLine(notice!.reason)
  expect(line).toContain(reason)
  expect(line).toContain('aria-label="Dismiss"')

  // Kept with the scene, so a page that opens it after another restart is told too, until this browser dismissed it.
  await after.close(id)
  const later = open()
  await later.load(id)
  expect(shown(later, id)).toEqual(notice)
  rememberDismissed(id, notice!)
  expect(shown(later, id)).toBeNull()

  // The next one is another reset, and is said.
  await later.close(id)
  await writeFile(snapshotOf(id), '{')
  const again = open()
  await again.load(id)
  expect(shown(again, id)).toMatchObject({ reason })

  // A reset a person asks for carries no reason, and takes the notice with it.
  await again.reset(id)
  expect(shown(again, id)).toBeNull()
  expect(await statusLine(null)).not.toContain('Dismiss')
  await again.close(id)
})

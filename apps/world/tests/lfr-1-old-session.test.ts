// A link to an LFR-01 session that was kept before a change to what the plant keeps, at the server's own door. The plant
// refuses such a save (sim/adapter.ts). World takes that as a now that no longer fits: the scene begins again from its
// beginning and says why on the page's status line (core/scenes/registry.ts, ui/begun-again.ts). Seen live on
// 28 December 2026 before this: "World could not answer; its log says why", a 500, and a Retry that failed again.
import { afterAll, expect, test } from 'bun:test'
import { newWorkspaceId } from '@leitbild/contracts'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { createServer } from '../src/core/api/server.ts'
import type { SceneId } from '../src/core/model/index.ts'
import type { SceneRegistry } from '../src/core/scenes/registry.ts'
import { scenePaths } from '../src/core/scenes/stored.ts'
import { lfrProjectionOf } from '../src/engines/lead-plant/laws/model.ts'
import { lfrRuntimeId } from '../src/engines/lead-plant/laws/sim/constants.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { discoverScenes } from '../src/scenes/definitions.ts'
import { createRoleSceneWorkspaces } from './fixtures/role-scenes.ts'

const lfrScenes = discoverScenes(join(import.meta.dir, '../src/scenes/lfr-1')), workspaceId = newWorkspaceId()
const begunAgain = { type: 'scene.reset', reason: 'Begun again: what was saved no longer fits this release' }

interface World { readonly base: string; readonly dataDir: string; readonly scenes: () => Promise<SceneRegistry>; readonly stop: () => Promise<void> }
/** World with all its plugins, as it runs; `left`: on the files another one left. */
const open = async (left?: string): Promise<World> => {
  const assembly = createWorldApplicationAssembly({ routing: createDirectRoutingAdapter() })
  const { workspaces, dataDir } = await createRoleSceneWorkspaces(assembly.plugins, lfrScenes, assembly.runtimeAdapters, left)
  await workspaces.provision(workspaceId)
  const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
  return { base: `http://127.0.0.1:${server.port}`, dataDir, scenes: async () => (await workspaces.getOrLoad(workspaceId)).scenes, stop: () => server.stop() }
}
let world: World | undefined
afterAll(async () => {
  await world?.stop()
  if (world) await rm(world.dataDir, { recursive: true, force: true })
})

/** What the page asks first when a link to a session is opened. */
const firstRequest = async (id: SceneId): Promise<{ readonly status: number; readonly text: string }> => {
  const response = await fetch(`${world!.base}/api/workspaces/${workspaceId}/world/scenes/${id}?scene=declarations`)
  return { status: response.status, text: await response.text() }
}
/** A session of LFR-01 kept by one World; then `change` is made to what the plant saved of it, and another World runs on those files. */
const keptAndChanged = async (change: (unit: Record<string, unknown>) => void): Promise<SceneId> => {
  await world?.stop()
  world = await open(world?.dataDir)
  const before = await world.scenes(), { id } = await before.create({ preparedId: 'lfr-01', paused: true })
  expect((await firstRequest(id)).status).toBe(200)
  await before.close(id)
  await world.stop()
  const path = scenePaths(join(world.dataDir, 'workspaces', workspaceId, 'world', 'scenes'), id).runtime(lfrRuntimeId)
  const kept = JSON.parse(await readFile(path, 'utf8'))
  expect(kept.state.units).toHaveLength(1)
  change(kept.state.units[0])
  await writeFile(path, JSON.stringify(kept))
  world = await open(world.dataDir)
  return id
}
/** The session opens, begun again, with its unit running as at the scene's beginning, and says why. */
const opensBegunAgain = async (id: SceneId): Promise<void> => {
  const { status, text } = await firstRequest(id)
  expect([status, text.includes('internal_error')]).toEqual([200, false])
  const scene = (await world!.scenes()).get(id)!
  expect(scene.events()[0]).toMatchObject(begunAgain)
  const unit = scene.snapshot().objects.map(lfrProjectionOf).find(projection => projection !== undefined)!
  expect([unit.state, unit.tripped]).toEqual(['running', false])
  // Asked again, as a page that reloads does: the same scene, and no second beginning.
  expect((await firstRequest(id)).status).toBe(200)
  expect(scene.events().filter(event => event.type === 'scene.reset')).toHaveLength(1)
}

test('a session kept in the form of before 27 December 2026, the calculation\'s fingerprint alone, opens begun again and says why', async () => {
  await opensBegunAgain(await keptAndChanged(unit => { unit['modelDigest'] = unit['plantVersion']; delete unit['plantVersion'] }))
}, 60_000)

test('a session kept by a plant with other alarms and trips opens begun again and says why', async () => {
  await opensBegunAgain(await keptAndChanged(unit => { unit['plantVersion'] = '0'.repeat(64) }))
}, 60_000)

test('a session kept by this plant opens as it was left', async () => {
  const id = await keptAndChanged(() => {})
  expect((await firstRequest(id)).status).toBe(200)
  expect((await world!.scenes()).get(id)!.events().some(event => event.type === 'scene.reset')).toBe(false)
}, 60_000)

import { newWorkspaceId } from '@leitbild/contracts'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import type { ActorId, IsoTimestamp, ObjectId } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { assembleSceneContext } from '../src/features/displays/context/scene-context.ts'
import { observationProviderFor } from '../src/features/displays/observation/port.ts'
import { resolveName, searchObservables, type SearchScene } from '../src/features/displays/observation/search.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes } from '../src/scenes/definitions.ts'
import { testScene } from './fixtures/scene.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// Refs the Assistant reads are whole and resolve (G1: T08 full refs; the resolver round trip). The scene context never
// cuts a ref to fit a line, and every ref search returns resolves exactly, a grid element's included, which its plugin
// declares only on request.

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const integrated = testScene('integrated-all-plugins')
const person = { id: 'actor:human:refs' as ActorId, label: 'Refs', role: 'operator' as const }
let registry: SceneRegistry
const cleanups: Array<() => Promise<void>> = []
afterAll(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const sceneOf = async (preparedId: string, seconds = 5): Promise<SceneRuntime> => {
  if (registry === undefined) {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-refs-'))
    registry = createSceneRegistry({
      dataDir, workspaceId: newWorkspaceId(), preparedScenes: [...builtinScenes, integrated],
      compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
      runtimeAdapters: assembly.runtimeAdapters,
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
      // An unleased test scene is never closed as idle: under load a read came after the 30 s idle close.
      idleRuntimeCloseTimer: () => () => {},
    })
    cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  }
  const scene = await registry.create({ preparedId })
  await scene.setClock({ paused: true })
  await scene.runMaximumPace(new Date(Date.parse(scene.snapshot().clock!.currentTime) + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
  return scene
}
const searchSceneOf = (scene: SceneRuntime): SearchScene => ({ objects: scene.snapshot().objects, plugins: scene.plugins(), port: scene.observations(person) })

describe('T08: the scene context never cuts a ref', () => {
  // The loss of offsite power after its switchyard fault (2 min), when trips and long lead refs fill the asset lines.
  for (const [preparedId, seconds] of [['halden-offsite-power-restoration', 180], [integrated.arranged.id, 60], ['halden-normal-operation', 30]] as const) {
    test(`${preparedId}: every ref in the context is whole, and dropped refs are counted`, async () => {
      const scene = await sceneOf(preparedId, seconds)
      const snapshot = scene.snapshot()
      const { text } = await assembleSceneContext({ title: preparedId, objects: snapshot.objects, clock: snapshot.clock, plugins: scene.plugins(), port: scene.observations(person), dashboards: [] })
      const leads = text.split('\n').flatMap(line => line.includes(' · lead: ') ? [line.slice(line.indexOf(' · lead: ') + ' · lead: '.length).split(', ')] : [])
      expect(leads.length).toBeGreaterThan(0)
      const refs = leads.flat().filter(entry => !/^\+\d+ refs$/.test(entry) && entry !== 'none declared')
      expect(refs.length).toBeGreaterThan(0)
      for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(400)
      const read = await scene.observations(person).read({ refs })
      expect({ unknown: read.unknown, refused: read.refused }).toEqual({ unknown: [], refused: [] })
      expect(new Set(read.observations.map(observation => observation.ref))).toEqual(new Set(refs))
    })
  }
})

describe('every ref search returns resolves exactly', () => {
  test('plant, grid (element-scoped values included) and weather refs from the integrated fixture', async () => {
    const scene = await sceneOf(integrated.arranged.id)
    const searchScene = searchSceneOf(scene)
    const observed = scene.snapshot().objects.filter(object => observationProviderFor(scene.plugins())(object) !== undefined)
    // A grid generator by its label brings the values its plugin declares only for that element.
    const grid = observed.find(object => object.pluginId === 'electric-grid')!
    const [declaration] = await searchScene.port.declarations([grid.id as ObjectId])
    if (!declaration || 'refused' in declaration) throw new Error('the grid declares nothing')
    const generator = declaration.elements.find(element => element.class === 'generator')!
    const results = await searchObservables(searchScene, [{ text: 'SG pressure' }, { text: 'pressurizer pressure' }, { text: generator.label }, { text: 'frequency', plugin: 'electric-grid' }, { text: 'air temperature' }, { text: 'wind speed' }])
    const refs = [...new Set(results.flatMap(result => result.matches.flatMap(match => match.ref === undefined ? [] : [match.ref])))]
    const plugins = new Set<string | undefined>(refs.map(ref => scene.snapshot().objects.find(object => object.id === ref.slice(0, ref.indexOf('#')))?.pluginId))
    expect(plugins).toEqual(new Set<string | undefined>(['process-plant', 'electric-grid', 'weather']))
    expect(refs.some(ref => ref.startsWith(`${grid.id}#`) && declaration.observables.every(observable => observable.ref !== ref))).toBe(true)
    for (const ref of refs) expect({ ref, resolved: await resolveName(searchScene, ref) }).toEqual({ ref, resolved: [ref] })
  })
})

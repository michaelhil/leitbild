import { afterEach, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { createWorldApplicationAssembly, worldPacks } from '../src/app-assembly.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { isSceneFormRefusal, type StoredScene } from '../src/core/scenes/stored.ts'
import type { ScenarioDefinition } from '../src/core/scenarios/definition.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene } from '../src/scenarios/definitions.ts'
import { sceneWith, sourceOf } from './fixtures/scene.ts'

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const supply = builtinScene('supply-run')
/** The shipped scene under another name, with these types beside or instead of its own. */
const authored = (id: string, types: NonNullable<StoredScene['arranged']['types']>) => sourceOf(sceneWith(supply, { id, types }), worldPacks)

test('a scene takes its library\'s values each time it begins: every unit type in full in what its now began from, its stored scene as written', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scenario-publish-'))
  const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
  const registry = createSimulationRunRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir, workspaceId: newWorkspaceId(), preparedScenes: [supply], runtimeAdapters: assembly.runtimeAdapters,
    compileScene: stored => compileScene(stored, assembly.packs, { routing }),
    scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs), scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }),
  })
  cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  const began = async (id: SimulationRunId) => (await registry.compiledScenarioForRun(id)).packConfigs.einsatz as { readonly unitTypes: ReadonlyArray<Record<string, unknown>> }
  const written = (types: ReadonlyArray<Record<string, unknown>>) => types.map(type => [type.id, type.is, type.label])

  // A prepared scene keeps no order of its types: they are a set.
  const prepared = await registry.create({ scenarioId: 'supply-run' })
  const seeded = [...(await began(prepared.id)).unitTypes].sort((a, b) => String(a.id).localeCompare(String(b.id)))
  expect(written(seeded)).toEqual([['depot', undefined, 'Depot'], ['supply-truck', undefined, 'Supply truck']])
  expect(await registry.arrangement(prepared.id)).toEqual(sourceOf(supply, worldPacks))

  const slow = { is: 'supply-truck', set: { 'speed-factor': 0.5 } }
  const made = await registry.create({ source: authored('publish-example', { ...supply.arranged.types, 'slow-truck': slow }) })
  // Types are a set: found by id.
  const slowBegan = (await began(made.id)).unitTypes.find(type => type.id === 'slow-truck')
  expect(slowBegan).toMatchObject({ label: 'Supply truck', 'speed-factor': 0.5 })
  expect(slowBegan).not.toHaveProperty('is')
  expect((await registry.storedScene(made.id))!.arranged.types!['slow-truck']).toEqual(slow)
  expect((await registry.previewScenario(authored('publish-preview', supply.arranged.types!))).initialInventory.length).toBeGreaterThan(0)

  // A unit type of a library type there is not is refused, naming it, and nothing is stored.
  // Refused whether the words are made for the door or the door reads them (the door takes the scene in step 5).
  const refused = await Promise.resolve().then(() => registry.create({ source: authored('publish-refused', { ...supply.arranged.types, odd: { is: 'no-such-type' } }) })).catch((error: unknown) => error)
  expect(isSceneFormRefusal(refused)).toBe(true)
  expect((refused as Error).message).toContain('types.odd: no plugin here plays no-such-type')
})

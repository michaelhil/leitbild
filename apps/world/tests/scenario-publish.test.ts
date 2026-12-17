import { afterEach, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { z } from 'zod'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import type { ScenarioDefinition } from '../src/core/scenarios/definition.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenarioDefinitions } from '../src/scenarios/definitions.ts'

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const unitTypesOf = (definition: ScenarioDefinition | undefined) =>
  (definition!.packs.find(selection => selection.id === 'einsatz')!.config as { readonly unitTypes: ReadonlyArray<Record<string, unknown>> }).unitTypes
const supply = builtinScenarioDefinitions.find(definition => definition.id === 'supply-run')!
const authored = (id: string, unitTypes: ReadonlyArray<Record<string, unknown>>): ScenarioDefinition => ({
  ...supply, id, packs: supply.packs.map(selection => selection.id === 'einsatz' ? { ...selection, config: { ...selection.config as object, unitTypes } } : selection),
})

test('a scene is published each time it begins: every library type written out and noted in what its now began from, its stored scene as written', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scenario-publish-'))
  const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
  const registry = createSimulationRunRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir, workspaceId: newWorkspaceId(), scenarioDefinitions: [supply], runtimeAdapters: assembly.runtimeAdapters,
    compileScenarioDefinition: source => compileScenarioDefinition(source, assembly.packs, { routing }),
    scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs), scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }),
  })
  cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  const began = async (id: SimulationRunId) => (await registry.compiledScenarioForRun(id)).packConfigs.einsatz as { readonly unitTypes: ReadonlyArray<Record<string, unknown>> }
  const written = (types: ReadonlyArray<Record<string, unknown>>) => types.map(type => [type.id, type.is, type['expanded-from']])

  // A prepared scene keeps no order of its types: they are a set.
  const prepared = await registry.create({ scenarioId: 'supply-run' })
  const seeded = [...(await began(prepared.id)).unitTypes].sort((a, b) => String(a.id).localeCompare(String(b.id)))
  expect(seeded.map(type => [type.id, type.is, type['expanded-from'], type.label])).toEqual([['depot', undefined, 'depot', 'Depot'], ['supply-truck', undefined, 'supply-truck', 'Supply truck']])
  expect(await registry.arrangement(prepared.id)).toEqual(supply)

  const slow = { id: 'slow-truck', is: 'supply-truck', components: { mobility: { speedFactor: 0.5 } } }
  const made = await registry.create({ source: authored('publish-example', [...unitTypesOf(supply), slow]) })
  // Types are a set: found by id.
  expect(written((await began(made.id)).unitTypes).find(([id]) => id === 'slow-truck')).toEqual(['slow-truck', undefined, 'supply-truck'])
  expect(unitTypesOf(await registry.arrangement(made.id)).find(type => type.id === 'slow-truck')).toEqual(slow)
  expect((await registry.previewScenario(authored('publish-preview', unitTypesOf(supply)))).initialInventory.length).toBeGreaterThan(0)

  const refused = await registry.create({ source: authored('publish-refused', [{ id: 'odd', is: 'no-such-type' }]) }).catch((error: unknown) => error)
  expect(refused).toBeInstanceOf(z.ZodError)
  expect((refused as z.ZodError).issues.map(issue => [issue.path.join('.'), issue.message.split(':')[0]])).toEqual([['packs.0.config.unitTypes.0', 'library_type_refused']])
})

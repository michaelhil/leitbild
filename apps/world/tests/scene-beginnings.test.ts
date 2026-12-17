// Each of World's prepared scenes begins exactly as it began before World compiled scenes from the form (FORM-NATIVE plan
// 1, step 3): its beginning, compiled the way a Simulation Run begins (the registry's create), against the one saved
// with the old path (tests/fixtures/beginnings, written once by a one-off before that path went), object by object.
import { afterAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { stableJson } from '@leitbild/module-runtime'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenarioDefinitions } from '../src/scenarios/definitions.ts'

const dataDir = await mkdtemp(join(tmpdir(), 'scene-beginnings-'))
const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
const registry = createSimulationRunRegistry({
  idleRuntimeCloseDelayMs: -1, dataDir, workspaceId: newWorkspaceId(), scenarioDefinitions: builtinScenarioDefinitions,
  runtimeAdapters: assembly.runtimeAdapters,
  compileScenarioDefinition: source => compileScenarioDefinition(source, assembly.packs, { routing }),
  scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs), scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }),
})
afterAll(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

type Json = Record<string, unknown>
/** A beginning as its fixture keeps it: each object as its id and the digest of its stable JSON, in the order it was made
 *  (a layout object alone is about 1 MB), and everything else as JSON holds it. */
type Kept = Json & { readonly initialObjects: ReadonlyArray<readonly [id: string, digest: string]> }
const saved = (id: string): Promise<Kept> => Bun.file(new URL(`./fixtures/beginnings/${id}.json`, import.meta.url)).json()
const digest = (object: unknown) => createHash('sha256').update(stableJson(object)).digest('hex')
/** A beginning as a Run writes it down and reads it back, kept as its fixture keeps it. */
const begun = async (id: string): Promise<Kept> => {
  const { initialObjects, ...rest } = JSON.parse(JSON.stringify(await registry.compiledScenarioForRun((await registry.create({ scenarioId: id })).id))) as Json & { readonly initialObjects: ReadonlyArray<Json & { readonly id: string }> }
  return { ...rest, initialObjects: initialObjects.map(object => [object.id, digest(object)] as const) }
}

test('there is a saved beginning for each prepared scene, and no other', async () => {
  const files = [...new Bun.Glob('*.json').scanSync(new URL('./fixtures/beginnings/', import.meta.url).pathname)].map(file => file.replace(/\.json$/, ''))
  expect(files.sort()).toEqual(builtinScenarioDefinitions.map(definition => definition.id).sort())
})

for (const { id } of builtinScenarioDefinitions) {
  test(`${id} begins as it began`, async () => {
    const [was, now] = [await saved(id), await begun(id)]
    // Its objects first, each named by its id, in the order they were made; then everything else the beginning holds.
    expect(now.initialObjects).toEqual(was.initialObjects)
    expect(now).toEqual(was)
  }, 60_000)
}

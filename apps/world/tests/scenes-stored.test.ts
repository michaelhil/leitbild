// The stored scene as the registry keeps it (core/scenes/stored.ts): made from each prepared scene, another as it
// stands, arranged anew over what was read, a now that no longer fits begun again with its reason, deleted.
import { newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { writtenFaults } from '@shared/components'
import { afterEach, expect, test } from 'bun:test'
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { arrangedDigest, arrangementOf, scenePaths, storedSceneOf } from '../src/core/scenes/stored.ts'
import type { ScenarioDefinition } from '../src/core/scenarios/definition.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { PackRuntimeAdapter } from '../src/simulation/protocol.ts'
import { builtinScenarioDefinitions, worldForm } from '../src/scenarios/definitions.ts'
import { fixturePackId } from './fixtures/fixture-pack.ts'
import { testScenarioDefinitions } from './fixtures/scenarios.ts'
import { createTestPackRuntimeAdapters, createTestScenarioRuntimeResolver, testScenarioAuthoring } from './helpers.ts'

const folders: string[] = []
afterEach(async () => { for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })

const registryIn = (dataDir: string, workspaceId: WorkspaceId, runtimeAdapters: ReadonlyArray<PackRuntimeAdapter> = createTestPackRuntimeAdapters()) =>
  createSimulationRunRegistry({ dataDir, workspaceId, scenarioRuntimeResolver: createTestScenarioRuntimeResolver(), ...testScenarioAuthoring(), runtimeAdapters })
const setup = async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scenes-stored-'))
  folders.push(dataDir)
  const workspaceId = newWorkspaceId()
  return { dataDir, workspaceId, registry: registryIn(dataDir, workspaceId) }
}
const pathsIn = (dataDir: string, workspaceId: WorkspaceId, id: SimulationRunId) => scenePaths(join(dataDir, 'workspaces', workspaceId, 'world', 'scenes'), id)
/** The response fixture as a scene's source written in this Workspace, and the same with one unit renamed. */
const own = { ...testScenarioDefinitions.find(source => source.id === 'test-response')!, id: 'own-response' } as ScenarioDefinition
const unitId = own.packs.flatMap(pack => pack.items).find(item => item.type === 'unit')!.id
const renamed: ScenarioDefinition = { ...own, packs: own.packs.map(pack => ({ ...pack, items: pack.items.map(item => item.id === unitId ? { ...item, label: 'Renamed unit' } : item) })) }
/** Advances scene `id` and waits until the advance has finished, paused. */
const advanced = async (registry: ReturnType<typeof registryIn>, id: SimulationRunId, minutes: number) => {
  await registry.advanceExecution(id, { minutes, onComplete: 'pause' })
  for (let attempt = 0; attempt < 400 && (await registry.executionStatus(id)).acceleration?.status === 'running'; attempt += 1) await Bun.sleep(25)
}
const labelIn = (runtime: { readonly snapshot: () => { readonly objects: ReadonlyArray<{ readonly id: string; readonly label?: string }> } }) =>
  runtime.snapshot().objects.find(object => object.id === unitId)?.label

test('each of the 19 prepared scenes is made a record without faults, at version 0, and read back as it was', () => {
  expect(builtinScenarioDefinitions).toHaveLength(19)
  for (const scene of builtinScenarioDefinitions) {
    const stored = storedSceneOf(scene, worldForm)
    expect({ id: scene.id, faults: writtenFaults(stored), version: stored.told.version }).toEqual({ id: scene.id, faults: [], version: 0 })
    expect(arrangementOf(stored, worldForm)).toEqual(scene)
  }
})

test('another as it stands begins at that moment, and Reset brings it back there, not to the beginning of the first', async () => {
  const { registry } = await setup()
  try {
    const first = await registry.create({ scenarioId: 'test-response' })
    await advanced(registry, first.id, 1)
    const moment = first.snapshot().clock!.currentTime
    const other = await registry.copy(first.id, {})
    expect(other.snapshot().clock?.currentTime).toBe(moment)
    const from = (await registry.storedScene(other.id))?.arranged.from
    expect([from?.scene, (from?.at ?? 0) >= 60]).toEqual([first.id, true])
    // Saving it unchanged writes nothing: it still begins at that moment.
    const unchanged = await registry.arrange(other.id, (await registry.arrangement(other.id))!, arrangedDigest((await registry.storedScene(other.id))!))
    expect([unchanged.began, (await registry.storedScene(other.id))?.told.version]).toEqual([false, 0])
    await advanced(registry, other.id, 1)
    expect((await registry.reset(other.id)).snapshot().clock?.currentTime).toBe(moment)
  } finally { await registry.shutdown() }
})

test('arranging a scene that has not started begins it again from the new arrangement at once', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ source: own, paused: true })
    const read = arrangedDigest((await registry.storedScene(made.id))!)
    const arranged = await registry.arrange(made.id, renamed, read)
    expect(arranged).toMatchObject({ began: true })
    expect(arranged.arranged).toBe(arrangedDigest((await registry.storedScene(made.id))!))
    expect((await registry.storedScene(made.id))?.told.version).toBe(1)
    expect(labelIn(await registry.load(made.id))).toBe('Renamed unit')
  } finally { await registry.shutdown() }
})

test('arranging a scene that has started keeps its now; Reset begins it from the new arrangement', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ source: own, paused: true })
    await advanced(registry, made.id, 1)
    const moved = made.snapshot().clock!.currentTime
    const arranged = await registry.arrange(made.id, renamed, arrangedDigest((await registry.storedScene(made.id))!))
    expect(arranged.began).toBe(false)
    const still = await registry.load(made.id)
    expect([still.snapshot().clock?.currentTime, labelIn(still)]).toEqual([moved, own.packs.flatMap(pack => pack.items).find(item => item.id === unitId)!.label])
    expect(labelIn(await registry.reset(made.id))).toBe('Renamed unit')
  } finally { await registry.shutdown() }
})

test('arranging over a record written since it was read is refused, and so is another id', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ source: own, paused: true })
    const read = arrangedDigest((await registry.storedScene(made.id))!)
    await registry.rename(made.id, 'Mine', own.title)
    await expect(registry.arrange(made.id, renamed, read)).rejects.toMatchObject({ code: 'scene_changed' })
    const now = arrangedDigest((await registry.storedScene(made.id))!)
    await expect(registry.arrange(made.id, { ...renamed, id: 'another' }, now)).rejects.toThrow('id: a scene keeps its id, own-response')
    expect((await registry.storedScene(made.id))?.arranged.label).toBe('Mine')
  } finally { await registry.shutdown() }
})

test('a now saved by an engine of another version begins again from its beginning, and its first event says why', async () => {
  const { dataDir, workspaceId, registry } = await setup()
  const made = await registry.create({ source: own, paused: true })
  await advanced(registry, made.id, 1)
  await registry.shutdown()
  // The next release ships the fixture's engine at another version.
  const later = registryIn(dataDir, workspaceId, createTestPackRuntimeAdapters().map(adapter => adapter.packId === fixturePackId ? { ...adapter, version: '9.9.9' } : adapter))
  try {
    const now = await later.load(made.id)
    expect(Date.parse(now.snapshot().clock!.currentTime) - Date.parse(own.world.startsAt)).toBeLessThan(1_000)
    expect(now.events()[0]).toMatchObject({ type: 'simulationRun.reset', reason: 'Begun again: it was saved by other versions of its plugins or engines' })
  } finally { await later.shutdown() }
})

test('a plant saved with an earlier plant model begins again from its beginning, and says so', async () => {
  const { dataDir, workspaceId, registry } = await setup()
  const made = await registry.create({ scenarioId: 'test-plant', paused: true })
  await advanced(registry, made.id, 0.1)
  await registry.shutdown()
  // The plant's model has changed since: its saved state names another model digest.
  const runtimes = pathsIn(dataDir, workspaceId, made.id).runtimes
  let changed = 0
  for (const file of await readdir(runtimes)) {
    const text = await readFile(join(runtimes, file), 'utf8')
    if (!text.includes('"modelDigest"')) continue
    await writeFile(join(runtimes, file), text.replace(/"modelDigest":"[0-9a-f]{64}"/g, () => { changed += 1; return `"modelDigest":"${'0'.repeat(64)}"` }))
  }
  expect(changed).toBeGreaterThan(0)
  const later = registryIn(dataDir, workspaceId)
  try {
    const now = await later.load(made.id)
    expect(now.events()[0]).toMatchObject({ type: 'simulationRun.reset', reason: 'Begun again: this release cannot take up its saved state' })
  } finally { await later.shutdown() }
})

test('delete removes the scene whole', async () => {
  const { dataDir, workspaceId, registry } = await setup()
  try {
    const made = await registry.create({ source: own })
    expect(await registry.delete(made.id)).toBe(true)
    await expect(access(pathsIn(dataDir, workspaceId, made.id).folder)).rejects.toThrow()
    expect(await registry.listKnown()).toEqual([])
  } finally { await registry.shutdown() }
})

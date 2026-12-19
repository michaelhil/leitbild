// The stored scene as the registry keeps it (core/scenes/stored.ts): another as it stands, arranged anew over what was
// read, World's own words refused at a door and kept by an arrange, a now that no longer fits begun again with its
// reason, deleted.
import { newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { afterEach, expect, test } from 'bun:test'
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { sceneDigest, givenSceneOf, isSceneFormRefusal, scenePaths } from '../src/core/scenes/stored.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { PackRuntimeAdapter } from '../src/simulation/protocol.ts'
import { fixtureCommandIds, fixturePackId } from './fixtures/fixture-pack.ts'
import { testScene } from './fixtures/scene.ts'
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
/** The response fixture as a scene of one's own in this Workspace, and the same with one unit renamed. */
const { arranged: response, told } = testScene('test-response')
const [unitId, unit] = Object.entries(response.parts).find(([, thing]) => thing.is === 'fixture-unit')!
const own = givenSceneOf({ told, arranged: { ...response, id: 'own-response' } })
const renamed = givenSceneOf({ told, arranged: { ...response, id: 'own-response', parts: { ...response.parts, [unitId]: { ...unit, label: 'Renamed unit' } } } })
/** Advances scene `id` and waits until the advance has finished, paused. */
const advanced = async (registry: ReturnType<typeof registryIn>, id: SimulationRunId, minutes: number) => {
  await registry.advanceExecution(id, { minutes, onComplete: 'pause' })
  for (let attempt = 0; attempt < 400 && (await registry.executionStatus(id)).acceleration?.status === 'running'; attempt += 1) await Bun.sleep(25)
}
const labelIn = (runtime: { readonly snapshot: () => { readonly objects: ReadonlyArray<{ readonly id: string; readonly label?: string }> } }) =>
  runtime.snapshot().objects.find(object => object.id === unitId)?.label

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
    const unchanged = await registry.arrange(other.id, givenSceneOf((await registry.storedScene(other.id))!), sceneDigest((await registry.storedScene(other.id))!))
    expect([unchanged.began, (await registry.storedScene(other.id))?.told.version]).toEqual([false, 0])
    await advanced(registry, other.id, 1)
    expect((await registry.reset(other.id)).snapshot().clock?.currentTime).toBe(moment)
  } finally { await registry.shutdown() }
})

test('arranging a scene that has not started begins it again from the new arrangement at once', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ scene: own, paused: true })
    const read = sceneDigest((await registry.storedScene(made.id))!)
    const arranged = await registry.arrange(made.id, renamed, read)
    expect(arranged).toMatchObject({ began: true })
    expect(arranged.digest).toBe(sceneDigest((await registry.storedScene(made.id))!))
    expect((await registry.storedScene(made.id))?.told.version).toBe(1)
    expect(labelIn(await registry.load(made.id))).toBe('Renamed unit')
  } finally { await registry.shutdown() }
})

test('arranging a scene that has started keeps its now; Reset begins it from the new arrangement', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ scene: own, paused: true })
    await advanced(registry, made.id, 1)
    const moved = made.snapshot().clock!.currentTime
    const arranged = await registry.arrange(made.id, renamed, sceneDigest((await registry.storedScene(made.id))!))
    expect(arranged.began).toBe(false)
    const still = await registry.load(made.id)
    expect([still.snapshot().clock?.currentTime, labelIn(still)]).toEqual([moved, unit.label])
    expect(labelIn(await registry.reset(made.id))).toBe('Renamed unit')
  } finally { await registry.shutdown() }
})

test('arranging over a record written since it was read is refused, and so is another id', async () => {
  const { registry } = await setup()
  try {
    const made = await registry.create({ scene: own, paused: true })
    const read = sceneDigest((await registry.storedScene(made.id))!)
    await registry.rename(made.id, 'Mine', response.label)
    await expect(registry.arrange(made.id, renamed, read)).rejects.toMatchObject({ code: 'scene_changed' })
    const now = sceneDigest((await registry.storedScene(made.id))!)
    await expect(registry.arrange(made.id, { ...renamed, arranged: { ...renamed.arranged, id: 'another' } }, now)).rejects.toThrow('id: a scene keeps its id, own-response')
    expect((await registry.storedScene(made.id))?.arranged.label).toBe('Mine')
  } finally { await registry.shutdown() }
})

test('events of one second play in the order they are written: swapped, they are another scene; the order of other words says nothing', async () => {
  const { registry } = await setup()
  const said = (text: string) => ({ at: 1, do: [{ tell: 'announce', by: fixturePackId, with: { text } }] })
  const events = { b: said('b'), a: said('a') }, at = (order: object) => ({ told: {}, arranged: { ...own.arranged, events: order } }) as typeof own
  try {
    const made = await registry.create({ scene: at(events), paused: true }), stored = (await registry.storedScene(made.id))!
    const played = async () => {
      await registry.reset(made.id)
      await advanced(registry, made.id, 0.1)
      return (await registry.load(made.id)).events().flatMap(event => event.type === 'command.issued' && event.command.kind === fixtureCommandIds.announce ? [(event.command.payload as { readonly text: string }).text] : [])
    }
    expect(await played()).toEqual(['b', 'a'])
    const swapped = at({ a: events.a, b: events.b }), read = sceneDigest(stored)
    expect(sceneDigest(swapped)).not.toBe(sceneDigest(givenSceneOf(stored)))
    const arranged = await registry.arrange(made.id, swapped, read)
    expect(arranged.digest).not.toBe(read)
    expect(Object.keys((await registry.storedScene(made.id))!.arranged.events!)).toEqual(['a', 'b'])
    expect(await played()).toEqual(['a', 'b'])
    // The same words in another order.
    const turned = Object.fromEntries(Object.entries(swapped.arranged).reverse()) as unknown as typeof swapped.arranged
    expect(await registry.arrange(made.id, { ...swapped, arranged: { ...turned, parts: Object.fromEntries(Object.entries(turned.parts).reverse()) } }, arranged.digest)).toEqual({ digest: arranged.digest, began: false })
  } finally { await registry.shutdown() }
})

const refusal = async (made: Promise<unknown>) => await made.then(() => undefined, (error: unknown) => isSceneFormRefusal(error) ? error.message : error)

test('what is no scene { arranged, told } is refused at a door in words for whoever gives it, beside the scene\'s own faults', async () => {
  const { registry } = await setup()
  try {
    for (const [given, why] of [
      ['a scene', 'scene: a scene is a table { arranged, told }'],
      [{ ...own, mood: 'calm', source: {} }, 'scene: "mood", "source" is not a word here; the words are arranged, told'],
      [{ ...own, told: ['calm'] }, 'told: is a table of the texts about the scene'],
      [{ arranged: { ...own.arranged, label: '' }, told: 'calm' }, 'told: is a table of the texts about the scene; label: a scene has a label'],
    ] as const) {
      expect(await refusal(registry.create({ scene: given }))).toBe(why)
      expect(await refusal(registry.preview(given))).toBe(why)
    }
    expect(await registry.listKnown()).toEqual([])
  } finally { await registry.shutdown() }
})

test('a door refuses World\'s own words, a scene\'s version and which scene a copy was made from; an arrange keeps the stored ones', async () => {
  const { registry } = await setup()
  try {
    const counted = { ...own, told: { ...own.told, version: 0 } }, copied = { ...own, arranged: { ...own.arranged, from: { scene: 'another', at: 0 } } }
    expect(await refusal(registry.create({ scene: counted }))).toBe('told.version: World counts the versions of a scene itself; leave it out')
    expect(await refusal(registry.preview(copied))).toBe('from: World says which scene a copy was made from; leave it out')
    expect(await registry.listKnown()).toEqual([])
    const made = await registry.create({ scene: own, paused: true })
    const other = await registry.copy(made.id, {}), stored = (await registry.storedScene(other.id))!, given = givenSceneOf(stored)
    expect([stored.arranged.from?.scene, given.arranged.from]).toEqual([made.id, undefined])
    const seen = sceneDigest(stored)
    expect(await refusal(registry.arrange(other.id, { ...given, arranged: { ...given.arranged, from: stored.arranged.from } }, seen))).toBe('from: World says which scene a copy was made from; leave it out')
    await registry.arrange(other.id, { ...given, arranged: { ...given.arranged, label: 'Another, arranged' } }, seen)
    // Arranged anew, it no longer begins at that moment: it was made from that scene.
    expect((await registry.storedScene(other.id))!.arranged).toEqual({ ...stored.arranged, label: 'Another, arranged', from: { scene: made.id } })
  } finally { await registry.shutdown() }
})

test('a now saved by an engine of another version begins again from its beginning, and its first event says why', async () => {
  const { dataDir, workspaceId, registry } = await setup()
  const made = await registry.create({ scene: own, paused: true })
  await advanced(registry, made.id, 1)
  await registry.shutdown()
  // The next release ships the fixture's engine at another version.
  const later = registryIn(dataDir, workspaceId, createTestPackRuntimeAdapters().map(adapter => adapter.packId === fixturePackId ? { ...adapter, version: '9.9.9' } : adapter))
  try {
    const now = await later.load(made.id)
    expect(Date.parse(now.snapshot().clock!.currentTime) - Date.parse(response.conditions.date!)).toBeLessThan(1_000)
    expect(now.events()[0]).toMatchObject({ type: 'simulationRun.reset', reason: 'Begun again: what was saved no longer fits this release' })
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
    expect(now.events()[0]).toMatchObject({ type: 'simulationRun.reset', reason: 'Begun again: what was saved no longer fits this release' })
  } finally { await later.shutdown() }
})

test('delete removes the scene whole', async () => {
  const { dataDir, workspaceId, registry } = await setup()
  try {
    const made = await registry.create({ scene: own })
    expect(await registry.delete(made.id)).toBe(true)
    await expect(access(pathsIn(dataDir, workspaceId, made.id).folder)).rejects.toThrow()
    expect(await registry.listKnown()).toEqual([])
  } finally { await registry.shutdown() }
})

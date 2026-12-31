import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import type { ActorId } from '../../core/model/index.ts'
import { compileScene } from '../../core/scenes/compile.ts'
import { createSceneRegistry } from '../../core/scenes/registry.ts'
import { createSceneRuntimeResolver } from '../../core/scenes/runtime-resolver.ts'
import { storedSceneSchema } from '../../core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { placeViewSchema, type Outline } from '../../engines/quarry/laws/model.ts'
import { sharedPlacePlugin } from './plugin.ts'
import { createSharedPlaceRuntimeAdapter, placeAddressesFromEnv } from './runtime.ts'
import { machineDataOf, taskDataOf } from './ui-plugin.ts'
import quarry from '../../scenes/halden-quarry.scene.json'

const addresses = { program: 'http://127.0.0.1:1', page: 'http://127.0.0.1:2/norway/' }
const load = (value: number) => [{ id: 'speed', label: 'Speed', unit: 'km/h', value: 0 }, { id: 'load', label: 'Load in the body', unit: 't', value }]

test('the machines stand where the place says, with their driver and load; a silent place is said and moves nothing', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-shared-place-')), plugins = [sharedPlacePlugin], asked: string[] = []
  const stand: Outline = { machines: {
    loader: { label: 'Loader', at: [11.4741, 59.0045], heading: 123, readings: load(0) },
    truck: { label: 'Truck', at: [11.4742, 59.0043], heading: 105, readings: load(12.3), by: 'Tor' },
  } }
  /** Nobody has opened the place yet. */
  let now: Outline | Error = { machines: {} }
  const ask = async (address: string): Promise<Outline> => {
    asked.push(address)
    if (now instanceof Error) throw now
    return now
  }
  const workspaceId = newWorkspaceId(), started = () => createSceneRegistry({
    dataDir, workspaceId, preparedScenes: [storedSceneSchema.parse(quarry)],
    runtimeAdapters: [createSharedPlaceRuntimeAdapter({ addresses, ask })], sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }),
    compileScene: stored => compileScene(stored, plugins, { routing: createDirectRoutingAdapter() }),
  })
  let registry = started()
  const until = async (is: () => boolean | Promise<boolean>): Promise<void> => {
    for (let i = 0; i < 60 && !await is(); i++) await Bun.sleep(50)
    expect(await is()).toBe(true)
  }
  const actor = { id: 'actor:test' as ActorId, label: 'Test', role: 'operator' as const }
  try {
    const scene = await registry.create({ preparedId: 'halden-quarry' })
    const truck = () => scene.snapshot().objects.find(object => object.id === 'truck')!
    const view = async () => placeViewSchema.parse((await scene.invokeCapability(actor, { capabilityId: 'world.shared-place.view', input: {} })).result)
    await until(() => asked.length > 1)
    expect(machineDataOf(truck())?.state).toBeUndefined()
    expect((await view()).trouble).toBeNull()
    now = stand
    await until(() => machineDataOf(truck())?.state !== undefined)
    expect(truck().spatial.position).toMatchObject({ point: { coordinates: [11.4742, 59.0043] }, headingDeg: 105 })
    expect(machineDataOf(truck())?.state).toMatchObject({ by: 'Tor', readings: load(12.3) })
    // the task began with the truck's driver, who already carried stone that nobody was seen to load
    const task = () => taskDataOf(scene.snapshot().objects.find(object => object.id === 'task')!)!.state
    await until(() => (task()?.spentS ?? 0) > 0)
    expect(task()).toMatchObject({ load: 12.3, loadedT: 0, broughtT: 0, work: { truck: { by: ['Tor'] }, loader: { by: [] } } })
    expect(new Set(asked)).toEqual(new Set([`http://127.0.0.1:1/halden-quarry/${scene.id}`]))
    expect(await view()).toEqual({ page: `http://127.0.0.1:2/norway/?place=halden-quarry&with=${scene.id}&tip=11.474726%2C59.004665%2C12`, trouble: null, paused: false })
    await scene.setClock({ paused: true })
    expect((await view()).paused).toBe(true)
    now = new Error('nobody answers')
    const before = truck().revision
    await until(async () => (await view()).trouble === 'nobody answers')
    expect(truck().revision).toBe(before)
    // a restart of World goes on with the task, a Reset begins it anew
    const spent = task()!.spentS
    await registry.shutdown()
    registry = started()
    const again = await registry.load(scene.id), kept = (from: typeof scene) => taskDataOf(from.snapshot().objects.find(object => object.id === 'task')!)!.state
    expect(kept(again)?.spentS).toBe(spent)
    now = stand
    await until(() => kept(again)!.spentS > spent)
    now = { machines: {} }
    expect(kept(await registry.reset(scene.id))).toBeUndefined()
  } finally {
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
}, 20_000)

test('no setting is a server without shared places, and half a setting is refused', () => {
  expect(placeAddressesFromEnv({})).toBeNull()
  expect(() => placeAddressesFromEnv({ LEITBILD_PLACES_URL: 'http://127.0.0.1:4341' })).toThrow()
})

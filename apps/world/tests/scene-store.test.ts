// World's store of scenes (core/scenes/scene-store.ts), with the real plugins and data in a temporary folder: who may
// send a record, at which version, what is refused with every fault, what a send changed, every version kept, and a copy
// of a shipped scene.
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { builtinWorldStartup } from '../src/builtin-startup.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { formGiven } from '../src/core/scenes/components.ts'
import { createSceneStore, type SceneStoreRefusal } from '../src/core/scenes/scene-store.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'

const dataDir = await mkdtemp(join(tmpdir(), 'world-scene-store-'))
afterAll(async () => { await rm(dataDir, { recursive: true, force: true }) })
const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
const { preparedScenes } = builtinWorldStartup(assembly.plugins)
const store = createSceneStore({ dataDir, compileScene: stored => compileScene(stored, assembly.plugins, { routing }), form: formGiven(assembly.plugins), preparedScenes })

const refused = async (work: Promise<unknown>): Promise<SceneStoreRefusal> => {
  try { await work } catch (error) { return error as SceneStoreRefusal }
  throw new Error('it was not refused')
}
/** The shipped supply run as a new scene's first send: its id, version 0, no `from`. */
const firstSend = (scene: string): StoredScene => {
  const { arranged, told } = preparedScenes.find(record => record.arranged.id === 'supply-run')!
  return { arranged: { ...arranged, id: scene }, told: { ...told, version: 0 } }
}

describe('a scene of the store', () => {
  test('a new scene has a v4 uuid and holds only its token until it is sent', async () => {
    const { scene, editToken } = await store.create()
    expect(scene).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(editToken).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(await store.read(scene)).toBeNull()
    expect(await readdir(join(dataDir, 'scenes', scene))).toEqual(['edit-token'])
    expect(await store.versions(scene)).toEqual([])
    expect(await refused(store.read('00000000-0000-4000-8000-000000000000'))).toMatchObject({ status: 404 })
  })

  test('a send without the token, or with a wrong one, is refused (403) and stores nothing', async () => {
    const { scene } = await store.create()
    for (const token of [null, '', crypto.randomUUID()]) {
      expect(await refused(store.send(scene, token, firstSend(scene)))).toMatchObject({ status: 403, code: 'edit_token' })
    }
    expect(await store.read(scene)).toBeNull()
  })

  test('an old version is refused (409) with the version now; another id, a changed from or a scene that does not compile with every fault (422); nothing is stored', async () => {
    const { scene, editToken } = await store.create()
    expect(await store.send(scene, editToken, firstSend(scene))).toMatchObject({ version: 1 })
    const read = (await store.read(scene))!
    expect(await refused(store.send(scene, editToken, firstSend(scene)))).toMatchObject({ status: 409, code: 'version', details: { version: 1 } })
    const twoFaults = await refused(store.send(scene, editToken, { ...read, arranged: { ...read.arranged, id: 'another', from: { scene: 'supply-run', version: 0 } } }))
    expect(twoFaults).toMatchObject({ status: 422, code: 'faults' })
    expect((twoFaults.details!.faults as Array<{ code: string }>).map(fault => fault.code)).toEqual(['id', 'from'])
    const { date: _, ...undated } = read.arranged.conditions
    const noDate = await refused(store.send(scene, editToken, { ...read, arranged: { ...read.arranged, conditions: undated } }))
    expect(noDate).toMatchObject({ status: 422, code: 'faults', details: { faults: [{ text: 'conditions.date: a scene World plays says when it begins' }] } })
    const malformed = await refused(store.send(scene, editToken, { arranged: { ...read.arranged, format: 'scene/0', label: '' }, told: { version: 1, scene } }))
    expect(malformed).toMatchObject({ status: 422, code: 'faults' })
    expect((malformed.details!.faults as Array<{ text: string }>).map(fault => fault.text.split(':')[0])).toEqual(['told.scene', 'format', 'label'])
    expect(await store.read(scene)).toEqual(read)
  }, 60_000)

  test('a copy of a shipped scene is stored at version 0, from it at its version; the shipped scene is never sent', async () => {
    const { scene, editToken } = await store.create('supply-run')
    const copy = (await store.read(scene))!
    expect(copy.told.version).toBe(0)
    expect(copy.arranged).toMatchObject({ id: scene, label: 'Supply run', from: { scene: 'supply-run', version: 0 } })
    expect(await store.read('supply-run')).toBe(preparedScenes.find(record => record.arranged.id === 'supply-run')!)
    expect(await refused(store.send('supply-run', editToken, await store.read('supply-run')))).toMatchObject({ status: 403, code: 'edit_token', message: expect.stringContaining('POST /api/scenes {"from": "supply-run"}') })
    expect(await refused(store.create('no-such-scene'))).toMatchObject({ status: 404 })
  })
})

describe('what a send changed, and every version kept', () => {
  test('a first send brings everything; a later one names what came, went and changed, texts as told.<word>', async () => {
    const { scene, editToken } = await store.create(), first = firstSend(scene)
    const { changes } = await store.send(scene, editToken, first)
    expect(changes.gone).toEqual([])
    expect(changes.other).toEqual([])
    expect(changes.came).toEqual(expect.arrayContaining(['brekke-depot', 'conditions.date', 'told.objectives']))
    const read = (await store.read(scene))!, { 'brekke-depot': _, ...parts } = read.arranged.parts
    const next = { arranged: { ...read.arranged, label: 'Supply run, mine', parts }, told: { ...read.told, notes: { author: 'Kari' } } }
    expect(await store.send(scene, editToken, next)).toEqual({ version: 2, changes: { came: ['told.notes'], gone: ['brekke-depot'], other: ['label'] } })
    expect(await store.send(scene, editToken, (await store.read(scene))!)).toEqual({ version: 2, changes: { came: [], gone: [], other: [] } })
  }, 60_000)

  test('each version is kept as it was stored, with when; one never stored is not found', async () => {
    const { scene, editToken } = await store.create('supply-run')
    const zero = (await store.read(scene))!
    await store.send(scene, editToken, { ...zero, arranged: { ...zero.arranged, label: 'One' } })
    const listed = await store.versions(scene)
    expect(listed.map(({ version }) => version)).toEqual([0, 1])
    for (const { at } of listed) expect(Date.parse(at!)).toBeGreaterThan(Date.now() - 60_000)
    expect(await store.version(scene, 0)).toEqual(zero)
    expect((await store.version(scene, 1)).arranged.label).toBe('One')
    expect(await refused(store.version(scene, 2))).toMatchObject({ status: 404, code: 'version_not_found' })
    const shipped = preparedScenes.find(record => record.arranged.id === 'supply-run')!
    expect(await store.versions('supply-run')).toEqual([{ version: shipped.told.version }])
    expect(await store.version('supply-run', shipped.told.version)).toBe(shipped)
    expect(await refused(store.versions(crypto.randomUUID()))).toMatchObject({ status: 404, code: 'scene_not_found' })
  }, 60_000)

  test('a note that is not a text is a fault at its word, and nothing is stored', async () => {
    const { scene, editToken } = await store.create('supply-run'), read = (await store.read(scene))!
    const faulty = await refused(store.send(scene, editToken, { ...read, told: { ...read.told, notes: { author: 'Kari', checks: ['one'] } } }))
    expect(faulty).toMatchObject({ status: 422, code: 'faults', details: { faults: [{ text: 'told.notes.checks: is a text' }] } })
    expect(await store.read(scene)).toEqual(read)
  })
})

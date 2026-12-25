import { expect, test, spyOn } from 'bun:test'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { mkdirSync, renameSync } from 'node:fs'
import { Database } from 'bun:sqlite'
import type { PluginRuntimeConnectionConfig } from '../src/simulation/protocol.ts'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { createManualIdleTimer, createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring, waitForCondition } from './helpers.ts'
import { createRuntimeHub } from '../src/simulation/runtime-hub.ts'
import { electricalPortsFromObject } from '../src/core/model/electrical.ts'
import { testScene } from './fixtures/scene.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'

const workspaceId = 'bc98c19c-af60-442b-b65a-6d0a1975cba3' as never
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(r => { resolve = r }); return { promise, resolve } }

test('Grid private-save then journal failure quarantines restore before reconnect; Reset begins the scene again', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-grid-commit-failure-'))
  let failEmission = false
  let connectCount = 0
  let sceneDir = ''
  const adapters = createTestPluginRuntimeAdapters().map(adapter => ({ ...adapter, connect: async (config: PluginRuntimeConnectionConfig) => {
    connectCount++
    const connection = await adapter.connect(config)
    return { ...connection, subscribe: (handler: Parameters<typeof connection.subscribe>[0]) => connection.subscribe(emission => {
      if (failEmission && emission.events.some(event => event.type === 'object.upserted' && event.provenance.causedByCommandId)) {
        failEmission = false
        // The installed Grid saves private state before emitting. Fail only the
        // subsequent journal append, retaining the prior bytes as evidence.
        renameSync(join(sceneDir, 'events.jsonl'), join(sceneDir, 'events-before-failure.jsonl'))
        mkdirSync(join(sceneDir, 'events.jsonl'))
      }
      handler(emission)
    }) }
  } }))
  const registry = createSceneRegistry({ dataDir, workspaceId, ...testSceneAuthoring(), runtimeAdapters: adapters,
    sceneRuntimeResolver: createTestSceneRuntimeResolver(), idleRuntimeCloseDelayMs: -1 })
  const errors = spyOn(console, 'error').mockImplementation(() => {})
  try {
    const scene = await registry.create({ preparedId: 'test-grid' })
    await scene.setClock({ paused: true })
    sceneDir = join(dataDir, 'workspaces', workspaceId, 'world', 'scenes', scene.id, 'now')
    const actor = { id: 'actor:grid-failure' as never, role: 'operator' as const, label: 'Operator' }
    const query = await scene.invokeCapability(actor, { capabilityId: 'world.electric-grid.assets.search', input: { gridId: 'norway', kinds: ['generator'], limit: 1 } })
    if (query.kind !== 'query') throw new Error('expected query')
    const assetId = (query.result as { assets: { id: string }[] }).assets[0]!.id
    await scene.checkpointForCopy()
    const privatePath = join(sceneDir, 'runtimes', 'electric-grid.local.json')
    const before = await readFile(privatePath, 'utf8')
    failEmission = true
    await expect(scene.invokeCapability(actor, { capabilityId: 'world.electric-grid.trip-generator', input: { gridId: 'norway', assetId } })).rejects.toMatchObject({ code: 'scene_commit_uncertain' })
    expect(await readFile(privatePath, 'utf8')).not.toBe(before)
    expect(scene.health()).toContainEqual(expect.objectContaining({ runtimeId: 'world.core', state: 'failed' }))
    await registry.close(scene.id)
    const connectedBeforeLoad = connectCount
    await expect(registry.load(scene.id)).rejects.toThrow('requires recovery')
    expect(connectCount).toBe(connectedBeforeLoad)
    expect((await registry.listKnown()).find(item => item.id === scene.id)?.loadError).toContain('requires recovery')
    // Reset is never refused: the now goes with its marker, and the scene begins again from its stored form.
    const again = await registry.reset(scene.id)
    expect(again.health().some(health => health.state === 'failed')).toBe(false)
    expect((await registry.listKnown()).find(item => item.id === scene.id)?.loadError).toBeUndefined()
    expect(await registry.delete(scene.id)).toBe(true)
  } finally { errors.mockRestore(); await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})

test('shutdown waits for healthy sibling checkpoints before reporting a failed scene close', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-shutdown-drain-'))
  const registry = createSceneRegistry({ dataDir, workspaceId, ...testSceneAuthoring(), runtimeAdapters: createTestPluginRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver(), idleRuntimeCloseDelayMs: -1 })
  const first = await registry.create({ preparedId: 'test-response' })
  const second = await registry.create({ preparedId: 'test-response' })
  const gate = deferred(), entered = deferred()
  const originalClose = second.close
  const failure = spyOn(first, 'close').mockRejectedValue(new Error('Checkpoint failure'))
  const delayed = spyOn(second, 'close').mockImplementation(async () => { entered.resolve(); await gate.promise; await originalClose() })
  let settled = false
  const closing = registry.shutdown().then(() => { settled = true; return null }, error => { settled = true; return error })
  try {
    await entered.promise
    await Bun.sleep(5)
    expect(settled).toBe(false)
    gate.resolve()
    expect(await closing).toBeInstanceOf(AggregateError)
    expect(registry.get(second.id)).toBeUndefined()
  } finally {
    gate.resolve()
    await closing
    failure.mockRestore(); delayed.mockRestore()
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('damaged optional history does not prevent checkpoint restore or masquerade as empty history', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scene-unavailable-history-'))
  const registry = createSceneRegistry({ dataDir, workspaceId, ...testSceneAuthoring(), runtimeAdapters: createTestPluginRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver(), idleRuntimeCloseDelayMs: -1 })
  try {
    const scene = await registry.create({ preparedId: 'test-response' })
    const objectIds = scene.snapshot().objects.map(object => object.id)
    await registry.close(scene.id)
    const path = join(dataDir, 'workspaces', workspaceId, 'world', 'scenes', scene.id, 'now', 'history.sqlite')
    const damaged = new Database(path)
    damaged.exec('DROP TABLE recording_samples')
    damaged.close()
    const original = await readFile(path)
    const restored = await registry.load(scene.id)
    expect(restored.snapshot().objects.map(object => object.id)).toEqual(objectIds)
    expect(restored.recordingStatus()).toMatchObject({ captureState: 'unavailable', sampleCount: null, lastError: expect.stringContaining('recording_samples') })
    expect(() => restored.recordedSamples({ mode: 'raw' })).toThrow('Historian unavailable')
    await restored.setClock({ paused: false })
    await registry.close(scene.id)
    expect(await readFile(path)).toEqual(original)
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})

test('regression: deleting during cold load does not resurrect a deleted scene', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'audit-run-race-'))
  const entered = deferred(), gate = deferred()
  let delay = false
  const adapters = createTestPluginRuntimeAdapters().map(adapter => ({ ...adapter, connect: async (config: PluginRuntimeConnectionConfig) => {
    const connection = await adapter.connect(config)
    if (delay) { entered.resolve(); await gate.promise }
    return connection
  }}))
  const registry = createSceneRegistry({ dataDir, workspaceId, ...testSceneAuthoring(), runtimeAdapters: adapters, sceneRuntimeResolver: createTestSceneRuntimeResolver(), idleRuntimeCloseDelayMs: -1 })
  try {
    const first = await registry.create({ preparedId: 'test-response' })
    await registry.close(first.id)
    delay = true
    const loading = registry.load(first.id)
    await entered.promise
    const deleting = registry.delete(first.id)
    gate.resolve()
    const deleted = await deleting
    await loading
    const loadedAfterDelete = registry.get(first.id) !== undefined
    expect(deleted).toBe(true)
    expect(loadedAfterDelete).toBe(false)
  } finally { gate.resolve(); for(const scene of registry.list()) await registry.close(scene.id); await rm(dataDir,{recursive:true,force:true}) }
})

test('regression: failed initial snapshot closes successful plugin connections', async () => {
  let closes = 0
  const hub = createRuntimeHub([{ id:'audit',version:'1.0.0',pluginId:'audit',clock:'simulation',capabilities:[],connect:async()=>({getSnapshot:async()=>{throw new Error('snapshot failure')},close:async()=>{closes++}} as never) }])
  await expect(hub.connect({ sceneId:'scene-audit' as never,scene:{preparedId:'audit',runtimeIds:['audit'],world:{startsAt:'2026-01-01T00:00:00.000Z' as never},initialObjects:[],connections:[],runtimeConfig:{}} })).rejects.toThrow('snapshot failure')
  expect(closes).toBe(1)
})

test('regression: pause longer than peer TTL preserves electrical connection on resume', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'audit-paused-grid-'))
  const registry = createSceneRegistry({ dataDir,workspaceId,...testSceneAuthoring(),runtimeAdapters:createTestPluginRuntimeAdapters(),sceneRuntimeResolver:createTestSceneRuntimeResolver(),idleRuntimeCloseDelayMs:-1 })
  try {
    const scene = await registry.create({preparedId:'halden-normal-operation'})
    await scene.setClock({paused:false}) // The guided Definition deliberately starts paused; this regression needs advancing peers.
    // Each plugin tick commits events and exchanges connection states; a loaded machine delays ticks, so wait for them.
    const ticked = (label: string, afterSeq: number) => waitForCondition(label, () => scene.snapshot().seq > afterSeq, { timeoutMs: 20_000 })
    await Bun.sleep(2100)
    await ticked('Plugins observe one another before the pause', 0)
    await scene.setClock({paused:true})
    const states = () => scene.snapshot().objects.flatMap(o=>electricalPortsFromObject(o).map(p=>({object:o.id,port:p.id,state:p.state})))
    const before = states()
    await Bun.sleep(5500) // The property: a wall-clock pause longer than the former 5 s peer TTL.
    await scene.setClock({paused:false})
    const resumedSeq = scene.snapshot().seq
    await Bun.sleep(2200)
    await ticked('Plugins tick after resuming', resumedSeq)
    await scene.setClock({paused:true})
    expect(before).toHaveLength(8)
    expect(before.every(p => p.state?.connected === true)).toBe(true)
    expect(states().every(p => p.state?.connected === true)).toBe(true)
  } finally { for(const scene of registry.list())await registry.close(scene.id);await rm(dataDir,{recursive:true,force:true}) }
},120_000) // A watchdog: at load 100 creating the four-unit scene alone takes seconds.

test('regression: API-only run lifetime honors idle policy and recent access', async () => {
  const dataDir = await mkdtemp(join(tmpdir(),'audit-run-leases-'))
  const idle = createManualIdleTimer()
  const registry = createSceneRegistry({dataDir,workspaceId,...testSceneAuthoring(),runtimeAdapters:createTestPluginRuntimeAdapters(),sceneRuntimeResolver:createTestSceneRuntimeResolver(),idleRuntimeCloseDelayMs:80,idleRuntimeCloseTimer:idle.arm})
  try {
    const scene=await registry.create({preparedId:'test-response'})
    await idle.advance(80)
    const stillLoadedWithoutLeases=registry.get(scene.id)!==undefined
    await registry.load(scene.id)
    const release=registry.acquireLease(scene.id,'realtime')
    release()
    await idle.advance(55)
    await registry.load(scene.id)
    await idle.advance(55)
    const loadedAfterRecentLoad=registry.get(scene.id)!==undefined
    expect(stillLoadedWithoutLeases).toBe(false)
    expect(loadedAfterRecentLoad).toBe(true)
  } finally {for(const scene of registry.list())await registry.close(scene.id);await rm(dataDir,{recursive:true,force:true})}
})

test('regression: unrelated observation does not clear health during a persistent runtime fault', async () => {
  const adapter = { id:'audit.health',version:'1.0.0',pluginId:'audit',clock:'none',capabilities:[{id:'world.audit.status',kind:'query'}],connect:async(config:any)=>({
    getSnapshot:async()=>({sceneId:config.sceneId,objects:[],capturedAt:'2026-09-02T00:00:00.000Z'}),
    subscribe:()=>()=>{},close:async()=>{},observeCommittedEvents:async()=>{},setClock:async()=>{},invokeQuery:async()=>{throw new Error('solver permanently stopped')},
  })}
  const hub = await createRuntimeHub([adapter as never]).connect({sceneId:'audit-health' as never,scene:{preparedId:'audit',runtimeIds:[adapter.id],world:{startsAt:'2026-09-02T00:00:00.000Z' as never},initialObjects:[],connections:[],runtimeConfig:{}}})
  try {
    await expect(hub.invokeQuery({ capabilityId:'world.audit.status',input:{}})).rejects.toThrow('solver permanently stopped')
    expect(hub.health?.()[0]?.state).toBe('degraded')
    await hub.observeCommittedEvents([])
    expect(hub.health?.()[0]?.state).toBe('degraded')
    await expect(hub.invokeQuery({ capabilityId:'world.audit.status',input:{}})).rejects.toThrow('solver permanently stopped')
  } finally {await hub.close()}
})

test('boundary: Save still rejects a separate unfinished event after another event is fixed',async()=>{
  const dataDir=await mkdtemp(join(tmpdir(),'audit-editor-'))
  const registry=createSceneRegistry({dataDir,workspaceId,...testSceneAuthoring(),runtimeAdapters:createTestPluginRuntimeAdapters(),sceneRuntimeResolver:createTestSceneRuntimeResolver()})
  try {
    const {arranged,told}=givenSceneOf(testScene('test-response'))
    const fixed={at:60,do:[{tell:'set-priority',by:'fixture',with:{taskId:'bravo',priority:'high'}}]}
    const unfinished={at:120,do:[]}
    await expect(registry.preview({arranged:{...arranged,events:{...arranged.events,'fixed-event':fixed,'unfinished-event':unfinished}},told})).rejects.toThrow('events.unfinished-event: an event is')
    await expect(registry.preview({arranged:{...arranged,events:{...arranged.events,'fixed-event':fixed}},told})).resolves.toBeDefined()
  } finally {await rm(dataDir,{recursive:true,force:true})}
})

test('request and explicit background ownership protect a scene until released', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scene-ownership-'))
  const idle = createManualIdleTimer()
  const registry = createSceneRegistry({ requestsEndWithinMs: 20, dataDir, workspaceId, ...testSceneAuthoring(), runtimeAdapters: createTestPluginRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver(), idleRuntimeCloseDelayMs: 40, idleRuntimeCloseTimer: idle.arm })
  try {
    const scene = await registry.create({ preparedId: 'test-response' })
    const release = registry.acquireLease(scene.id, 'api')
    await expect(registry.reset(scene.id)).rejects.toThrow('active requests')
    await idle.advance(80)
    expect(registry.get(scene.id)).toBe(scene)
    await registry.setBackgroundExecution(scene.id, true)
    release()
    await idle.advance(80)
    expect(registry.get(scene.id)).toBe(scene)
    expect(registry.leaseSummary(scene.id).leasesByKind.background).toBe(1)
    await registry.setBackgroundExecution(scene.id, false)
    await idle.advance(39)
    expect(registry.get(scene.id)).toBe(scene)
    await idle.advance(1)
    expect(registry.get(scene.id)).toBeUndefined()
    // Deleting is explicit: it stops a scene under a request in flight instead of refusing.
    const requested = await registry.create({ preparedId: 'test-response' })
    const releaseRequested = registry.acquireLease(requested.id, 'api')
    expect(await registry.delete(requested.id)).toBe(true)
    releaseRequested()
    expect(registry.get(requested.id)).toBeUndefined()
    expect((await registry.listKnown()).map(summary => summary.id)).toEqual([scene.id])
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})

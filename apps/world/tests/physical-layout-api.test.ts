import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { describe, expect, spyOn, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { plantAt, sceneOf } from './fixtures/scene.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { physicalLayoutPlugin } from '../src/plugins/physical-layout/plugin.ts'
import { pwrShutdownCoolingUnitPhysicalDesignRef } from '../src/plugins/physical-layout/design.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from '../src/plugins/process-plant/sim/adapter.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { layoutLiveResponseSchema } from '../src/ui/physical-layout/read-model.ts'
import { physicalSubjectStatus } from '../src/ui/physical-layout/status.ts'
import { resolvePhysicalSubjectOperation } from '../src/ui/physical-layout/operation.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import type { ObservationPort } from '../src/features/displays/observation/port.ts'
import { createRoleSceneRegistry } from './fixtures/role-scenes.ts'
import { actorIdSchema, type IsoTimestamp } from '../src/core/model/index.ts'
import type { WorldPlugin } from '../src/core/plugins/protocol.ts'

const written = sceneOf({ id: 'layout-api-proof', parts: { 'proof': plantAt('Current PWR', 11.47, 59.087, { 'layout-proof': 'Current unit layout' }) } })
const input = { layoutObjectId: 'layout-proof', expectedRevision: pwrShutdownCoolingUnitPhysicalDesignRef.digest }
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const route = async (registry: SceneRegistry, id: string, body: unknown = input, actor: 'anonymous' | 'ai' = 'anonymous', suffix = '') => {
  const request = new Request(`http://leitbild.test/api/workspaces/${registry.workspaceId}/world/scenes/${id}/displays/layout${suffix}`, post(body))
  const response = await handleSceneApi(request, new URL(request.url), { registry, accessContext: accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: actor === 'ai' ? { kind: 'ai', id: 'agent:proof' } : { kind: 'anonymous' } }), roleHolders: () => ({}) })
  if (!response) throw new Error('Layout route was not handled')
  return { status: response.status, body: await response.json() as unknown }
}
const withScene = async (work: (registry: SceneRegistry, scene: SceneRuntime) => Promise<void>,source=written,ownerPlugin:WorldPlugin=processPlantPlugin): Promise<void> => {
  const plugins = [ownerPlugin, physicalLayoutPlugin]
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-layout-api-'))
  const registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, workspaceId: newWorkspaceId(), preparedScenes: [source], compileScene: stored => compileScene(stored, plugins, { routing: createDirectRoutingAdapter() }), sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), runtimeAdapters: [createLocalProcessPlantPluginRuntimeAdapter()] })
  try { const scene = await registry.create({ preparedId: source.arranged.id }); await scene.setClock({ paused: true }); await work(registry, scene) }
  finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}
const wrapObservations = (scene: SceneRuntime, read: (original: ObservationPort) => ObservationPort) => {
  const original = scene.observations.bind(scene)
  return spyOn(scene, 'observations').mockImplementation(actor => read(original(actor)))
}
const errorCode = (body: unknown): string | undefined => (body as { error?: { code?: string } }).error?.code

describe('Real PWR layout display boundary', () => {
  test('current full connected layout acquires exact route endpoints, flow and equipment roles in one owner sample',async()=>{
    await withScene(async(registry,scene)=>{
      let reads=0
      const spy=wrapObservations(scene,original=>({...original,read:async request=>{reads++;return original.read(request)}}))
      try{
        const response=await route(registry,scene.id,{...input,expectedRevision:pwrShutdownCoolingUnitPhysicalDesignRef.digest})
        if(response.status!==200)throw Error(JSON.stringify(response.body))
        expect(response.status).toBe(200)
        const parsed=layoutLiveResponseSchema.parse(response.body),routeSubject=parsed.subjects.find(subject=>subject.elementId==='main-feedwater-pump-a-to-header')!
        expect(reads).toBe(1)
        expect(routeSubject.topology).toMatchObject({kind:'connection',directed:true,from:{elementId:'mainFeedwaterPumpA',port:'outlet'},to:{elementId:'feedwaterHeader',port:'inletA'}})
        expect(routeSubject.topology!.bindings.some(binding=>binding.role==='flow')).toBe(true)
        const acquired=new Map(parsed.sample.observations.map(observation=>[observation.ref,observation]))
        for(const subject of parsed.subjects)for(const value of subject.topology?.values??[])expect(acquired.has(value.ref)).toBe(true)
        const operation=resolvePhysicalSubjectOperation(routeSubject,parsed.sample.observations,false)
        expect(operation.connection).toEqual(routeSubject.topology!.kind==='connection'?routeSubject.topology!:null)
        expect(operation.flows.length).toBeGreaterThan(0)
        for(const flow of operation.flows)if(flow.quality==='good')expect(acquired.get(flow.ref)!.value).toBe(flow.value)
        for(const id of ['rcs-hot-leg-a','main-steam-header-to-turbine-stop-valve','circulating-water-pump-to-condenser']){
          const subject=parsed.subjects.find(subject=>subject.elementId===id)!
          expect(subject.topology!.bindings.some(binding=>binding.role==='flow')).toBe(true)
          expect(resolvePhysicalSubjectOperation(subject,parsed.sample.observations,false).flows.length).toBeGreaterThan(0)
        }
        const expectedIncident: Record<string, string[]> = {
          mainSteamHeader: [...['a','b','c','d'].map(loop=>`msiv-${loop}-to-main-steam-header`),'main-steam-header-to-turbine-stop-valve','main-steam-header-to-turbine-bypass-valve'],
          feedwaterHeader: ['main-feedwater-pump-a-to-header','main-feedwater-pump-b-to-header',...['a','b','c','d'].map(loop=>`feedwater-header-to-control-valve-${loop}`)],
          auxFeedwaterHeader: ['motor-afw-pump-to-header','turbine-afw-pump-to-header','motor-afw-pump-b-to-header',...['a','b','c','d'].map(loop=>`aux-feedwater-header-to-valve-${loop}`)],
          safetyInjectionHeader: ['safety-injection-pump-a-to-header','safety-injection-pump-b-to-header',...['a','b','c','d'].map(loop=>`safety-injection-header-to-cold-leg-${loop}`)],
          containmentSprayHeader: ['containment-spray-pump-a-to-header','containment-spray-pump-b-to-header','containment-spray-header-to-containment'],
          ...Object.fromEntries(['a','b'].flatMap(t => { const train=t.toUpperCase(); return [
            [`rhrSuctionHeader${train}`, [`rhr-rwst-suction-valve-${t}-to-suction-header`,`rhr-sump-suction-valve-${t}-to-suction-header`,`rhr-shutdown-suction-${t}-to-header`,`rhr-suction-header-${t}-to-pump`]],
            [`rhrDischargeHeader${train}`, [`rhr-heat-exchanger-${t}-to-discharge-header`,`rhr-discharge-header-${t}-to-injection-valve`,`rhr-discharge-header-${t}-to-si-piggyback-valve`]],
            [`siSuctionHeader${train}`, [`si-rwst-suction-valve-${t}-to-suction-header`,`si-piggyback-valve-${t}-to-suction-header`,`si-suction-header-${t}-to-pump`]],
          ] })),
          pressurizerReliefHeader: ['pressurizer-relief-to-tank','pressurizer-safety-valves-to-tank','pressurizer-relief-header-to-tank'],
          turbine: ['turbine-stop-valve-to-turbine','turbine-exhaust-to-condenser','turbine-generator-to-unit-aux-transformer'],
        }
        for (const [id, expected] of Object.entries(expectedIncident)) {
          const node=parsed.subjects.find(subject=>subject.elementId===id)!,topology=node.topology!
          if(topology.kind!=='node')throw Error(`Expected component topology: ${id}`)
          expect(topology.connections!.map(connection=>connection.id).sort()).toEqual(expected.sort())
          expect(topology.connections!.every(connection=>(connection.from.elementId===id||connection.to.elementId===id)&&connection.from.label&&connection.to.label&&connection.from.port&&connection.to.port)).toBe(true)
          const operation=resolvePhysicalSubjectOperation(node,parsed.sample.observations,false)
          expect(operation.componentConnections).toEqual(topology.connections!);expect(operation.connection).toBeNull()
        }
        const electrical=parsed.subjects.find(subject=>subject.elementId==='unit-bus-a-to-mainFeedwaterPumpA')!,electricalOperation=resolvePhysicalSubjectOperation(electrical,parsed.sample.observations,false)
        expect(electricalOperation.flows).toEqual([])
        expect(electricalOperation.conducting).not.toBeNull()
        const pump=parsed.subjects.find(subject=>subject.elementId==='mainFeedwaterPumpA')!,valve=parsed.subjects.find(subject=>subject.elementId==='feedwaterControlValveA')!
        expect(pump.topology!.bindings.some(binding=>binding.role==='running')).toBe(true)
        expect(resolvePhysicalSubjectOperation(pump,parsed.sample.observations,false).equipment!.running).not.toBeNull()
        expect(valve.topology!.bindings.some(binding=>binding.role==='position')).toBe(true)
        expect(resolvePhysicalSubjectOperation(valve,parsed.sample.observations,true).equipment!.positions.every(position=>position.quality==='stale'&&position.fraction===null)).toBe(true)
      }finally{spy.mockRestore()}
    })
  })

  test('one real owner acquisition parses in the exact UI schema and retains owner quality, labels and epoch', async () => withScene(async (registry, scene) => {
    let reads = 0
    const spy = wrapObservations(scene, original => ({ ...original, read: async request => { reads++; return original.read(request) } }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(200)
      const parsed = layoutLiveResponseSchema.parse(response.body)
      expect(parsed.scope).toMatchObject({ sceneId: scene.id, layoutObjectId: 'layout-proof', revision: pwrShutdownCoolingUnitPhysicalDesignRef.digest, objectId: 'proof', pluginId: 'process-plant', targetsDigest: '3671b7b5535cca495c0fd6a09dd4891c7020d6044569d6b27b24f5c1c5b8cba5', sequence: scene.snapshot().seq })
      expect(parsed.subjects.length).toBeGreaterThan(7)
      expect(parsed.sample.observations.length).toBeGreaterThan(0)
      expect(parsed.sample.at).toMatchObject({ at: scene.snapshot().clock!.currentTime, clock: 'simulation', paused: true })
      expect(reads).toBe(1)
      expect(parsed.subjects.every(subject => subject.values.every(value => value.ref.startsWith('proof#')))).toBe(true)
      const acquired = new Set(parsed.sample.observations.map(observation => observation.ref))
      expect(parsed.subjects.every(subject => subject.values.length <= 8 && subject.values.every(value => acquired.has(value.ref)))).toBe(true)
      const semantic = parsed.subjects.flatMap(subject => subject.topology ? [subject.topology] : [])
      expect(semantic.length).toBeGreaterThan(0)
      expect(semantic.every(topology => topology.values.every(value => acquired.has(value.ref)))).toBe(true)
      expect(semantic.flatMap(topology => topology.bindings).some(binding => binding.role === 'running' || binding.role === 'conducting')).toBe(true)
      const condenser = parsed.subjects.find(subject => subject.elementId === 'condenser')!
      expect(physicalSubjectStatus({ subject: { objectId: parsed.scope.objectId, pluginId: parsed.scope.pluginId, elementId: condenser.elementId, label: condenser.label }, values: condenser.values, observations: parsed.sample.observations }, parsed.sample.alerts, false).quality).toBe('good')
      const second = layoutLiveResponseSchema.parse((await route(registry, scene.id)).body)
      expect(second.scope.epoch).toBe(parsed.scope.epoch)
      expect(second.scope.sequence).toBe(parsed.scope.sequence)
    } finally { spy.mockRestore() }
  }))

  test('closed scene stays closed, AI is refused and a stale revision reads no owner data', async () => withScene(async (registry, scene) => {
    let reads = 0
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => { reads++; return original.read(request) } }))
    try {
      const stale = await route(registry, scene.id, { ...input, expectedRevision: 'wrong-revision' })
      expect(stale.status).toBe(409)
      expect(errorCode(stale.body)).toBe('layout_revision_mismatch')
      expect(reads).toBe(0)
      const ai = await route(registry, scene.id, input, 'ai')
      expect(ai.status).toBe(403)
      expect(errorCode(ai.body)).toBe('display_route_for_people')
      const forged = await route(registry, scene.id, { ...input, objectId: 'unbound', subjectIds: ['core'] })
      expect(forged.status).toBe(400)
      await registry.close(scene.id)
      const load = spyOn(registry, 'load')
      try {
        const closed = await route(registry, scene.id)
        expect(closed.status).toBe(409)
        expect(errorCode(closed.body)).toBe('scene_not_loaded')
        expect(registry.get(scene.id)).toBeUndefined()
        expect(load).not.toHaveBeenCalled()
      } finally { load.mockRestore() }
    } finally { observations.mockRestore() }
  }))

  test('role gates precede layout resolution', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      const unroled = await route(registry, scene.id)
      expect(unroled.status).toBe(403)
      expect(errorCode(unroled.body)).toBe('role_required')
      const unknown = await route(registry, scene.id, input, 'anonymous', '?roles=ghost')
      expect(unknown.status).toBe(400)
      expect(errorCode(unknown.body)).toBe('unknown_role')
    } finally { await registry.shutdown() }
  })

  test('a changed subject of the owner model is refused before any live observation read', async () => withScene(async (registry, scene) => {
    const original = scene.plugins()
    // One subject fewer: a change to what the layout reads (step 8).
    const pluginsSpy = spyOn(scene, 'plugins').mockImplementation(() => original.map(plugin => plugin.descriptor.id !== 'process-plant' ? plugin : { ...plugin, physicalTargets: async object => { const description = await processPlantPlugin.physicalTargets!(object); return { ...description, subjects: description.subjects.slice(1) } } }))
    let reads = 0
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => { reads++; return original.read(request) } }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(409)
      expect(errorCode(response.body)).toBe('layout_model_mismatch')
      expect(reads).toBe(0)
    } finally { observations.mockRestore(); pluginsSpy.mockRestore() }
  }))

  test('owner stale quality reaches the real client status unchanged', async () => withScene(async (registry, scene) => {
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => { const answer = await original.read(request); return { ...answer, observations: answer.observations.map(observation => ({ ...observation, quality: 'stale' as const })) } } }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(200)
      const parsed = layoutLiveResponseSchema.parse(response.body)
      const subject = parsed.subjects.find(subject => subject.values.length > 0)!
      const status = physicalSubjectStatus({ subject: { objectId: parsed.scope.objectId, pluginId: parsed.scope.pluginId, elementId: subject.elementId, label: subject.label }, values: subject.values, observations: parsed.sample.observations }, parsed.sample.alerts, false)
      expect(status.quality).toBe('stale')
      expect(status.word).toBeNull()
    } finally { observations.mockRestore() }
  }))

  test('a real turbine trip and acknowledgement reach the layout through the shared owner alarm lifecycle', async () => withScene(async (registry, scene) => {
    const operator = { id: actorIdSchema.parse('actor:layout-alarm-proof'), label: 'Layout alarm proof', role: 'operator' as const }
    const before = layoutLiveResponseSchema.parse((await route(registry, scene.id)).body)
    expect(before.sample.alerts).toHaveLength(0)
    const outcome = await scene.invokeCapability(operator, { capabilityId: 'world.process-plant.action.invoke', input: { plantId: 'proof', actionId: 'turbine-trip', parameters: {} } })
    expect(outcome.kind).toBe('command')
    if (outcome.kind !== 'command') throw new Error('Turbine trip did not issue a command')
    expect(outcome.result.ok).toBe(true)
    const target = new Date(Date.parse(scene.snapshot().clock!.currentTime) + 2_000).toISOString() as IsoTimestamp
    await scene.runMaximumPace(target, { shouldStop: () => false, onProgress: () => undefined })
    await scene.setClock({ paused: true })
    const tripped = layoutLiveResponseSchema.parse((await route(registry, scene.id)).body)
    expect(tripped.sample.alerts.length).toBeGreaterThan(0)
    expect(tripped.scope.sequence).toBeGreaterThan(before.scope.sequence)
    expect(tripped.scope.epoch).toBe(before.scope.epoch)
    const row = tripped.sample.alerts.find(row => row.state === 'active-unack' && row.acknowledge !== undefined)
    if (!row?.acknowledge) throw new Error('Trip produced no acknowledgeable owner alarm')
    const acknowledged = await scene.invokeCapability(operator, { capabilityId: row.acknowledge.capabilityId, input: row.acknowledge.input })
    expect(acknowledged.kind).toBe('command')
    const after = layoutLiveResponseSchema.parse((await route(registry, scene.id)).body)
    expect(after.sample.alerts.find(candidate => candidate.key === row.key)?.state).toBe('active-ack')
    expect(after.sample.alerts).toHaveLength(tripped.sample.alerts.length)
    const owner = scene.snapshot().objects.find(object => object.id === 'proof')!
    expect(new Set(after.sample.alerts.map(row => row.alert.id))).toEqual(new Set(owner.alerts.map(alert => alert.id)))
  }))

  test('a mid-acquisition owner refusal does not become a successful partial status sample', async () => withScene(async (registry, scene) => {
    const observations = wrapObservations(scene, original => ({ ...original, read: async () => ({ observations: [], unknown: [], refused: [{ objectId: 'proof' as never, refused: { code: 'role_required', message: 'Owner read denied during acquisition' } }], leads: [] }) }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(409)
      expect(errorCode(response.body)).toBe('layout_observation_refused')
    } finally { observations.mockRestore() }
  }))

  test('an unknown requested owner ref does not silently disappear from a successful sample', async () => withScene(async (registry, scene) => {
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => {
      const result = await original.read(request), missing = result.observations[0]!.ref
      return { ...result, observations: result.observations.slice(1), unknown: [missing] }
    } }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(409)
      expect(errorCode(response.body)).toBe('layout_observation_unknown')
    } finally { observations.mockRestore() }
  }))

  test('an omitted selected reading is refused even if the owner forgets to mark it unknown', async () => withScene(async (registry, scene) => {
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => {
      const result = await original.read(request)
      return { ...result, observations: result.observations.slice(1) }
    } }))
    try {
      const response = await route(registry, scene.id)
      expect(response.status).toBe(409)
      expect(errorCode(response.body)).toBe('layout_observation_missing')
    } finally { observations.mockRestore() }
  }))

  test('a reset waits for the acquisition under way, which keeps its epoch, and then changes the confirmed epoch', async () => withScene(async (registry, scene) => {
    const first = layoutLiveResponseSchema.parse((await route(registry, scene.id)).body)
    let release!: () => void, entered!: () => void
    const enteredRead = new Promise<void>(resolve => { entered = resolve }), held = new Promise<void>(resolve => { release = resolve })
    const observations = wrapObservations(scene, original => ({ ...original, read: async request => { const result = await original.read(request); entered(); await held; return result } }))
    try {
      const pending = route(registry, scene.id)
      await enteredRead
      const resetting = registry.reset(scene.id)
      expect(await Promise.race([resetting.then(() => 'reset'), Bun.sleep(50).then(() => 'waits')])).toBe('waits')
      release()
      const same = layoutLiveResponseSchema.parse((await pending).body)
      expect(same.scope.epoch).toBe(first.scope.epoch)
      const reset = await resetting
      await reset.setClock({ paused: true })
      const current = layoutLiveResponseSchema.parse((await route(registry, reset.id)).body)
      expect(current.scope.epoch).not.toBe(first.scope.epoch)
    } finally { release(); observations.mockRestore() }
  }))
})

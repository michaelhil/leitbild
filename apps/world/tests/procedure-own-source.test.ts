import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { createKnowledge } from '@leitbild/knowledge'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { actorIdSchema } from '../src/core/model/index.ts'
import type { WorldPlugin } from '../src/core/plugins/protocol.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createProcedureSourceService } from '../src/features/procedures/source.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { procedureSources } from '../src/procedure-sources.ts'
import { fixturePlugin } from './fixtures/fixture-plugin.ts'
import { createRoleSceneWorkspaces, sidedNames, sidedScene } from './fixtures/role-scenes.ts'
import { plantAt, sceneOf } from './fixtures/scene.ts'
import { createTestPluginRuntimeAdapters, testPlugins } from './helpers.ts'

// Who asks for procedures and names no source means those of the units in the scene, never the first source World knows.
// Two plugins with procedures of their own, each with a small source here; both sources hold a procedure of the same id.

const plant = processPlantPlugin.procedures!.sourceId, other = 'fixture-procedures', revision = 'c'.repeat(40)
const never = (): never => { throw new Error('Not asked in this test') }
const withProcedures: WorldPlugin = { ...fixturePlugin, procedures: {
  sourceId: other, scopeIdForObject: object => object.label.startsWith('Unit') ? String(object.id) : null,
  signalReadQuery: never, tagValidationQuery: never, assessmentsQuery: never,
} }
const plugins = testPlugins.map(plugin => plugin.descriptor.id === fixturePlugin.descriptor.id ? withProcedures : plugin)
const unitAt = (label: string) => ({ is: 'fixture-unit', label, at: { lon: 10.7387, lat: 59.9365 }, set: { speedMps: 15 } })
const prepared = [
  sceneOf({ id: 'one-plant', parts: { p1: plantAt('Plant One', 11.37, 59.12) } }),
  sceneOf({ id: 'other-only', parts: { a12: unitAt('Unit A-12'), a21: unitAt('Unit A-21') } }),
  sceneOf({ id: 'both', parts: { p1: plantAt('Plant One', 11.37, 59.12), a12: unitAt('Unit A-12') } }),
  sceneOf({ id: 'neither', parts: { north: { is: 'fixture-site', label: 'North site', at: { lon: 10.7387, lat: 59.9365 } } } }),
]

const pathOf = (sourceId: string) => `${sourceId}/RESPONSE.md`
const knowledge = createKnowledge({ revision, documents: [plant, other].map(sourceId => ({ path: pathOf(sourceId), content: `---
type: procedure
procedure-md: 0.7
procedure-id: RESPONSE
title: Response of ${sourceId}
category: custom-category
csfs-monitored: [test-condition]
---
# Response of ${sourceId}
## Step 1 [id: look]
Check: the unit is calm
- Calm → END
` })) })

const registries: WorldWorkspaceRuntimeRegistry[] = [], directories: string[] = []
afterAll(async () => {
  for (const registry of registries) await registry.shutdown()
  await Promise.all(directories.map(path => rm(path, { recursive: true, force: true })))
})

/** The Assistant's calls in a World with these sources and plugins, one scene for each prepared id. */
const worldWith = async (sourceIds: ReadonlyArray<string>, withPlugins: ReadonlyArray<WorldPlugin> = plugins) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-own-source-')), workspaceId = newWorkspaceId()
  directories.push(dataDir)
  const registry = createWorldWorkspaceRuntimeRegistry({
    dataDir, moduleState: createWorldModuleState({ dataDir }), idleRuntimeCloseDelayMs: -1, preparedScenes: prepared,
    compileScene: stored => compileScene(stored, withPlugins, { routing: createDirectRoutingAdapter() }),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: withPlugins }), runtimeAdapters: createTestPluginRuntimeAdapters(),
    procedureSourceService: createProcedureSourceService({
      sources: sourceIds.map(sourceId => ({ sourceId, label: sourceId, repository: 'test', ref: 'publication', procedurePath: sourceId })),
      retentionDirectory: join(dataDir, 'procedure-publications'), loadKnowledge: async () => knowledge,
    }),
  })
  registries.push(registry)
  const call = async (path: string, method: string, body: unknown) => {
    const request = new Request(`http://world.test/internal/workspaces/${workspaceId}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return (await handleWorldModuleApi(request, new URL(request.url), registry))!
  }
  await call('', 'PUT', { workspaceId })
  return async (preparedId: string) => {
    const scene = await registry.getLoaded(workspaceId)!.scenes.create({ preparedId })
    await scene.setClock({ paused: true })
    return async (capabilityId: string, input: unknown): Promise<{ readonly status: number; readonly body: any }> => {
      const response = await call(`/capabilities/${capabilityId}/invoke`, 'POST', { workspaceId, capabilityId, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id }, input,
        access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'ai', id: 'assistant' } }) })
      return { status: response.status, body: await response.json() }
    }
  }
}

/** The three questions about procedures, as the Assistant asks them: the list, one document by its id, and the page behind it. */
const questions = (sourceId?: string) => {
  const named = sourceId === undefined ? {} : { sourceId }
  return [
    ['world.procedure.catalog.list', named],
    ['world.procedure.document.read', { ...named, procedureId: 'RESPONSE' }],
    ['world.procedure.source.read', { ...named, sourceRevision: revision, sourcePath: pathOf(sourceId ?? plant) }],
  ] as const
}

describe('procedures asked for without a source', () => {
  // World lists the scene's own source second here: what stands first is not what is meant.
  for (const [preparedId, own, first] of [['one-plant', plant, other], ['other-only', other, plant]] as const) {
    test(`${preparedId}: the list, a document and the page behind it are those of the units in the scene`, async () => {
      const ask = await (await worldWith([first, own]))(preparedId)
      const list = await ask('world.procedure.catalog.list', {})
      expect([list.status, list.body.result?.source.sourceId, list.body.result?.procedures.map((one: { title: string }) => one.title)]).toEqual([200, own, [`Response of ${own}`]])
      const document = await ask('world.procedure.document.read', { procedureId: 'RESPONSE' })
      expect([document.status, document.body.result?.source.sourceId, document.body.result?.title]).toEqual([200, own, `Response of ${own}`])
      const page = await ask('world.procedure.source.read', { sourceRevision: revision, sourcePath: pathOf(own) })
      expect([page.status, page.body.result?.title]).toEqual([200, `Response of ${own}`])
    })
  }

  test('units of two sources: refused with each source and its units, and what it names answers at once', async () => {
    const ask = await (await worldWith([plant, other]))('both')
    for (const [capabilityId, input] of questions()) {
      const refused = await ask(capabilityId, input)
      expect([refused.status, refused.body.error?.code]).toEqual([400, 'capability_input_rejected'])
      expect(refused.body.error.message).toStartWith('The units of this scene have procedures of their own: name sourceId. ')
      for (const named of [`${plant} for Plant One (p1)`, `${other} for Unit A-12 (a12)`]) expect(refused.body.error.message).toContain(named)
    }
    for (const sourceId of [plant, other]) for (const [capabilityId, input] of questions(sourceId)) expect((await ask(capabilityId, input)).status).toBe(200)
  })

  test('a source the World does not have is said, not replaced by the one it has', async () => {
    const ask = await (await worldWith([plant]))('other-only')
    for (const [capabilityId, input] of questions()) {
      const refused = await ask(capabilityId, input)
      expect([refused.status, refused.body.error?.message]).toEqual([404, `The procedures of Unit A-12 (a12), Unit A-21 (a21) are in the source ${other}, which this World does not have.`])
    }
  })

  test('no unit with procedures: with several sources the caller names one', async () => {
    const ask = await (await worldWith([plant, other]))('neither')
    for (const [capabilityId, input] of questions()) {
      const refused = await ask(capabilityId, input)
      expect(refused.status).toBe(400)
      expect(refused.body.error.message).toStartWith(`This World has 2 procedure sources (${plant}, ${other}): name sourceId`)
    }
  })

  // A start names its unit, so its source is known also where the list has to be asked for by name.
  test('a start without a source runs the procedure written for the unit it is for', async () => {
    const ask = await (await worldWith([other, plant]))('both')
    for (const [plantId, own] of [['p1', plant], ['a12', other]] as const) {
      const started = await ask('world.procedure.run.start', { procedureId: 'RESPONSE', scope: { plantId } })
      expect([started.status, started.body.result?.pinned.sourceId, started.body.result?.pinned.sourcePath]).toEqual([200, own, pathOf(own)])
      const run = await ask('world.procedure.run.read', { runId: started.body.result.pinned.runId })
      expect([run.body.result?.run.plantId, run.body.result?.run.sourceId]).toEqual([plantId, own])
    }
  })

  test('a start for a unit without procedures, or whose source this World lacks, is refused and takes no other', async () => {
    const start = async (ask: (capabilityId: string, input: unknown) => Promise<{ readonly status: number; readonly body: any }>, plantId: string) => {
      const refused = await ask('world.procedure.run.start', { procedureId: 'RESPONSE', scope: { plantId } })
      return [refused.status, refused.body.error?.message]
    }
    // The one source here is another plugin's: World's only one is not the unit's own, whether its plugin has none or has none for it.
    for (const withPlugins of [testPlugins, plugins]) {
      expect(await start(await (await worldWith([plant], withPlugins))('neither'), 'north')).toEqual([409, 'No procedures are written for north.'])
    }
    expect(await start(await (await worldWith([plant]))('both'), 'a12')).toEqual([409, `The procedures of a12 are in the source ${other}, which this World does not have.`])
  })

  test('a start tells a role that sees only some sides nothing of a unit: an unseen one is answered like an unknown one', async () => {
    const names = sidedNames('own'), workspaceId = newWorkspaceId()
    const { workspaces, dataDir } = await createRoleSceneWorkspaces(undefined, [sidedScene('own')])
    registries.push(workspaces); directories.push(dataDir)
    await workspaces.provision(workspaceId)
    const scene = await (await workspaces.getOrLoad(workspaceId)).scenes.create({ preparedId: 'sided-scene' })
    const refusal = async (roleId: string, plantId: string): Promise<string> => {
      const actor: Actor = { id: actorIdSchema.parse('actor:human:reader'), label: 'Reader', role: 'operator', roleIds: [roleId] }
      const outcome = await scene.invokeCapability(actor, { capabilityId: 'world.procedure.run.start', input: { procedureId: 'RESPONSE', scope: { plantId } } }).catch((error: unknown) => error as Error)
      return outcome instanceof Error ? outcome.message : outcome.kind === 'command' && !outcome.result.ok ? outcome.result.reason : 'not refused'
    }
    const notOffered = 'Capability world.procedure.run.start is not offered to a role that sees only some sides'
    expect([await refusal('blue-lead', names.redUnit.id), await refusal('blue-lead', 'nobody')]).toEqual([notOffered, notOffered])
    // Who sees everything is told which it is, by the id it sent.
    expect([await refusal('umpire', names.redUnit.id), await refusal('umpire', 'nobody')]).toEqual([`No procedures are written for ${names.redUnit.id}.`, 'procedure target no longer exists: nobody'])
  })

  test('the source a shipped plugin names is one World has', () => {
    expect(procedureSources.map(source => source.sourceId)).toContain(plant)
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { givenSceneOf, type GivenScene } from '../src/core/scenes/stored.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createTestPackRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// D-88 and D13 ("hide the script"), for the AI actor only: an injected fault's command and its result are withheld
// from journal reads (changes, wait), counted without content; a scene's script (its events, what is said at them, its
// guide) is withheld from the Run's inspection and left out of a prepared scene and its inspection, and an AI arranges a
// scene without touching it, nor learning of it from a refusal. People, the instructor among them, keep every view.

let workspaces: WorldWorkspaceRuntimeRegistry
let dataDir: string
const workspaceId = newWorkspaceId() as WorkspaceId
let run: SimulationRunId
const fault = 'steam-generator-tube-leak-a'

type Call = { readonly status: number; readonly body: any }
const invoke = async (capabilityId: string, config: { readonly actor: 'human' | 'ai'; readonly input?: unknown; readonly definition?: { readonly id: string; readonly revisionId: string } }): Promise<Call> => {
  const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceId, capabilityId, input: config.input ?? {},
      ...(config.definition !== undefined ? { definition: { workspaceId, moduleId: 'world', type: 'world.prepared-scene', ...config.definition } }
        : run === undefined ? {} : { resource: { workspaceId, moduleId: 'world', type: 'world.simulation-run', id: run } }),
      access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: config.actor === 'ai' ? { kind: 'ai', id: 'fault-test-agent' } : { kind: 'human', id: 'instructor' } }),
    }),
  })
  const response = (await handleWorldModuleApi(request, new URL(request.url), workspaces))!
  return { status: response.status, body: await response.json() }
}
/** A prepared scene as the Workspace lists it. */
const definition = async (id: string) => {
  const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/definitions`)
  const listed = await (await handleWorldModuleApi(request, new URL(request.url), workspaces))!.json() as { definitions: Array<{ ref: { id: string }; currentRevisionId: string }> }
  return { id, revisionId: listed.definitions.find(entry => entry.ref.id === id)!.currentRevisionId }
}

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'world-hidden-faults-'))
  workspaces = createWorldWorkspaceRuntimeRegistry({ dataDir, moduleState: createWorldModuleState({ dataDir }),
    sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(), runtimeAdapters: createTestPackRuntimeAdapters() })
  await workspaces.provision(workspaceId)
  // A person scripts the same fault an hour in, in a scene of their own, and says something when it comes: the scene's
  // script holds a scripted fault.
  const plant = (await invoke('world.prepared-scene.read', { actor: 'human', definition: await definition('test-plant') })).body.result.scene as GivenScene
  const scripted = await invoke('world.scene.create', { actor: 'human', input: { scene: {
    arranged: { ...plant.arranged, id: 'own-plant', events: { 'scripted-leak': { at: 3_600, do: [{ tell: fault, to: 'plant:halden-a1', with: { leakPercent: 1 } }] } } },
    told: { ...plant.told, says: [{ event: 'scripted-leak', at: 3_600, guidance: { id: 'leak-said', title: 'Tube leak', message: 'Watch the steam generator' } }] },
  } } })
  expect(scripted.status).toBe(201)
  run = scripted.body.result.scene.id
  // The instructor injects a tube leak and trips the turbine; only the leak is a fault the model marks.
  expect((await invoke('world.process-plant.action.invoke', { actor: 'human', input: { plantId: 'plant:halden-a1', actionId: fault, parameters: { leakPercent: 1 } } })).status).toBe(200)
  expect((await invoke('world.process-plant.action.invoke', { actor: 'human', input: { plantId: 'plant:halden-a1', actionId: 'turbine-trip', parameters: {} } })).status).toBe(200)
})
afterAll(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

/** The digest of the scene as stored, which an arrange names (seen). */
const digest = async (): Promise<string> => (await invoke('world.simulation-run.inspect', { actor: 'ai' })).body.result.sections.find((section: { id: string }) => section.id === 'identity').data.digest
const storedScene = async (): Promise<GivenScene> => givenSceneOf((await (await workspaces.getOrLoad(workspaceId)).simulationRuns.storedScene(run))!)
/** A scene without its script, as an AI caller writes it. */
const placed = ({ arranged: { events: _events, ...arranged }, told: { says: _says, guide: _guide, ...told } }: GivenScene) => ({ arranged, told })
const script = /scripted-leak|events|says|steam-generator|leakPercent|3600/

const actions = (events: ReadonlyArray<any>) => events.filter(event => event.type === 'command.issued' && event.command.kind === 'world.process-plant.action.invoke').map(event => event.command.payload.actionId)

describe('an injected fault is withheld from an AI caller\'s journal reads (D-88)', () => {
  test('changes: the fault\'s command and result are left out and counted; other instructor events stay; a person reads all', async () => {
    const ai = await invoke('world.simulation-run.changes', { actor: 'ai', input: { afterSequence: 0, limit: 500 } })
    expect(ai.status).toBe(200)
    expect(actions(ai.body.result.events)).toEqual(['turbine-trip'])
    expect(ai.body.result.withheld).toBe(2)
    expect(JSON.stringify(ai.body)).not.toContain(fault)
    const person = await invoke('world.simulation-run.changes', { actor: 'human', input: { afterSequence: 0, limit: 500 } })
    expect(actions(person.body.result.events)).toEqual([fault, 'turbine-trip'])
    expect(person.body.result.withheld).toBeUndefined()
  })

  test('wait: a command the AI waits for is never the fault\'s', async () => {
    const ai = await invoke('world.simulation-run.wait', { actor: 'ai', input: { afterSequence: 0, maxWaitMs: 1_000, events: [{ type: 'command.issued' }] } })
    expect(ai.status).toBe(200)
    expect(actions(ai.body.result.events)).toEqual(['turbine-trip'])
    expect(JSON.stringify(ai.body)).not.toContain(fault)
    const person = await invoke('world.simulation-run.wait', { actor: 'human', input: { afterSequence: 0, maxWaitMs: 1_000, events: [{ type: 'command.issued' }] } })
    expect(actions(person.body.result.events)).toContain(fault)
  })
})

describe('a scene\'s script is hidden from AI callers (D13)', () => {
  test('the Run\'s inspection has no timeline section for an AI caller; a person\'s has it', async () => {
    const sections = (call: Call) => call.body.result.sections.map((section: { id: string }) => section.id)
    const ai = await invoke('world.simulation-run.inspect', { actor: 'ai' })
    expect(sections(ai)).not.toContain('timeline')
    expect(JSON.stringify(ai.body)).not.toContain(fault)
    expect(sections(await invoke('world.simulation-run.inspect', { actor: 'human' }))).toContain('timeline')
  })

  test('an AI caller arranges what is placed: the script stays as it is, unseen, and a scene carrying any of it is refused', async () => {
    const stored = await storedScene(), seen = await digest(), { arranged, told } = placed(stored)
    expect(Object.keys(stored.arranged.events!)).toEqual(['scripted-leak'])
    expect(stored.told.says!.map(say => say.event)).toEqual(['scripted-leak'])
    // Its events, or what is said at them, or a guide.
    for (const carrying of [{ arranged: stored.arranged, told }, { arranged, told: stored.told }, { arranged, told: { ...told, guide: { id: 'own', title: 'Own guide', steps: [] } } }]) {
      const refused = await invoke('world.simulation-run.arrange', { actor: 'ai', input: { scene: carrying, seen } })
      expect([refused.status, refused.body.error.code]).toEqual([403, 'scene_script_hidden'])
    }
    const renamed = await invoke('world.simulation-run.arrange', { actor: 'ai', input: { scene: { arranged: { ...arranged, label: 'Plant with a leak' }, told }, seen } })
    expect(renamed.status).toBe(200)
    expect(await storedScene()).toEqual({ ...stored, arranged: { ...stored.arranged, label: 'Plant with a leak' } })
  })

  test('each text an AI arrangement leaves out stays as stored, and each it gives replaces that one; a person\'s arrangement replaces them all', async () => {
    const before = await storedScene(), texts = { objectives: ['Find the leak'], records: { 'process-plant': { profileId: 'operations' } } }
    const arrange = async (actor: 'human' | 'ai', scene: unknown) => await invoke('world.simulation-run.arrange', { actor, input: { scene, seen: await digest() } })
    expect((await arrange('human', { ...before, told: { ...before.told, ...texts } })).status).toBe(200)
    const stored = await storedScene(), { arranged } = placed(stored)
    expect(stored.told).toMatchObject(texts)
    // Nothing told, and nothing else changed: nothing is written.
    expect((await arrange('ai', { arranged })).body.result).toEqual({ digest: await digest(), began: false })
    const quiet = await arrange('ai', { arranged: { ...arranged, label: 'Told nothing' } })
    expect([quiet.status, Object.keys(quiet.body.result).sort()]).toEqual([200, ['began', 'digest']])
    expect(await storedScene()).toEqual({ ...stored, arranged: { ...stored.arranged, label: 'Told nothing' } })
    expect((await arrange('ai', { arranged, told: { objectives: ['Isolate it'] } })).status).toBe(200)
    expect(await storedScene()).toEqual({ ...stored, told: { ...stored.told, objectives: ['Isolate it'] } })
    expect((await arrange('ai', { arranged, told: { objectives: [] } })).status).toBe(200)
    expect((await storedScene()).told).toEqual({ ...stored.told, objectives: [] })
    const carrying = await arrange('ai', { arranged, told: { objectives: [], says: [] } })
    expect([carrying.status, carrying.body.error.code]).toEqual([403, 'scene_script_hidden'])
    expect((await arrange('human', { arranged: stored.arranged })).status).toBe(200)
    expect((await storedScene()).told).toEqual({})
    expect((await arrange('human', before)).status).toBe(200)
    expect(await storedScene()).toEqual(before)
  })

  test('an AI arrangement that takes away or renames a thing the script names is refused without a word of the script; a person is told where', async () => {
    const stored = await storedScene(), seen = await digest(), { arranged, told } = placed(stored)
    const { 'plant:halden-a1': plant, ...others } = arranged.parts
    for (const parts of [others, { ...others, 'plant:halden-a2': plant! }]) {
      const refused = await invoke('world.simulation-run.arrange', { actor: 'ai', input: { scene: { arranged: { ...arranged, parts }, told }, seen } })
      expect([refused.status, refused.body.error.code]).toEqual([422, 'scene_form_refused'])
      expect(JSON.stringify(refused.body)).not.toMatch(script)
    }
    const renamed = await invoke('world.simulation-run.arrange', { actor: 'ai', input: { scene: { arranged: { ...arranged, parts: { ...others, 'plant:halden-a2': plant! } }, told }, seen } })
    expect(renamed.body.error.message).toBe('The scene needs the things this arrangement removes or changes; keep them as they are')
    expect(await storedScene()).toEqual(stored)
    const person = await invoke('world.simulation-run.arrange', { actor: 'human', input: { scene: { ...stored, arranged: { ...stored.arranged, parts: { ...others, 'plant:halden-a2': plant! } } }, seen } })
    expect([person.status, person.body.error.code]).toEqual([422, 'scene_form_refused'])
    expect(person.body.error.message).toContain('events.scripted-leak')
  })

  test('a prepared scene and its inspection come without its script for an AI caller; a person\'s with it', async () => {
    const target = await definition('test-response')
    const read = await invoke('world.prepared-scene.read', { actor: 'ai', definition: target })
    expect(read.status).toBe(200)
    const hidden = read.body.result.scene as GivenScene
    expect([hidden.arranged.events, hidden.told.says, hidden.told.guide]).toEqual([undefined, undefined, undefined])
    const shown = (await invoke('world.prepared-scene.read', { actor: 'human', definition: target })).body.result.scene as GivenScene
    expect(Object.keys(shown.arranged.events!)).toContain('task-bravo-raised')
    expect(shown.told.says!.map(say => say.event)).toContain('scene-started')
    const inspected = await invoke('world.prepared-scene.inspect', { actor: 'ai', definition: target })
    expect(inspected.body.result.sections.map((section: { id: string }) => section.id)).not.toContain('timeline')
    const inspectedScene = inspected.body.result.sections.find((section: { id: string }) => section.id === 'authored-definition').data as GivenScene
    expect([inspectedScene.arranged.events, inspectedScene.told.says, inspectedScene.told.guide]).toEqual([undefined, undefined, undefined])
    expect(JSON.stringify(inspected.body)).not.toContain('task-bravo-raised')
    expect((await invoke('world.prepared-scene.inspect', { actor: 'human', definition: target })).body.result.sections.map((section: { id: string }) => section.id)).toContain('timeline')
  })
})

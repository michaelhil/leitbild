import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import type { RecommendAnswer } from '../src/packs/einsatz/recommendation-schema.ts'
import type { Situation } from '../src/packs/einsatz/situation/schema.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'

/**
 * E.4, unpaid: an AI agent authors a new asset type with configuration only. It reads the authoring description and
 * makes a scene whose Einsatz configuration chooses the dispatch library's base for a rescue boat and a quay of its own
 * and sets their values in the library's words, with a person-in-water template and a call. No code knows the boat.
 * The scene keeps the types as kept settings of the base, and the boat is then dispatched through situation, recommend
 * and unit.order.
 */

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
let dataDir = ''
let workspaces: WorldWorkspaceRuntimeRegistry
const workspaceId: WorkspaceId = newWorkspaceId()

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'einsatz-ai-authoring-'))
  workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir, moduleState: createWorldModuleState({ dataDir }), runtimeAdapters: assembly.runtimeAdapters,
    workspaceCapabilities: assembly.packs.flatMap(pack => pack.workspaceCapabilities ?? []),
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.packs, { routing }), scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs),
  })
  await workspaces.provision(workspaceId)
})
afterAll(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

const ai = async (capabilityId: string, input: unknown, target: Record<string, unknown> = {}): Promise<{ readonly status: number; readonly body: any }> => {
  const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, capabilityId, input, ...target, access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'ai', id: 'einsatz-author-agent' } }) }),
  })
  const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
  if (!response) throw new Error(`Module route did not handle ${capabilityId}`)
  return { status: response.status, body: await response.json() }
}

/** What an agent writes from the authoring description: one new type, one new template, one call. */
const harbourRescue = {
  id: 'harbour-rescue',
  title: 'Harbour rescue',
  world: { startsAt: '2026-09-03T12:00:00.000Z' },
  view: { map: { center: [11.38, 59.12], zoom: 13 } },
  packs: [{
    id: 'einsatz',
    config: {
      priorities: [{ id: 'urgent', label: 'Urgent', code: 'U1', responseTargetS: 600 }, { id: 'routine', label: 'Routine', code: 'U2' }],
      loadClasses: [{ id: 'swimmer', label: 'Swimmer', code: 'S', noun: { one: 'swimmer', other: 'swimmers' } }],
      unitTypes: [
        { id: 'rescue-boat', is: 'dispatch-unit', label: 'Rescue boat', set: {
          icon: 'life-buoy', tags: ['boat'], public: false, 'mobility-mode': 'direct', speed: 12, 'mobilize-time': 30, provides: ['water-rescue'],
          'on-scene-time': 120, 'carry-capacity': 2, 'carry-classes': ['swimmer'], 'deliver-rule': 'nearest-accepting', 'return-after-idle': 60 } },
        { id: 'quay', is: 'dispatch-unit', label: 'Quay', set: { icon: 'anchor', tags: [], public: true, accepts: ['swimmer'], slots: 1, 'handover-time': 60, accepting: true } },
      ],
      taskTemplates: [{ id: 'person-in-water', label: 'Person in water', icon: 'waves', priority: 'urgent', requires: [{ provides: 'water-rescue', count: 1, label: { one: 'boat', other: 'boats' } }] }],
    },
    items: [
      { type: 'unit', id: 'unit:boat-1', label: 'Boat 1', unitType: 'rescue-boat', position: [11.37, 59.115] },
      { type: 'unit', id: 'site:quay', label: 'Guest quay', unitType: 'quay', position: [11.385, 59.12] },
      { type: 'task', id: 'task:piw-1', label: 'W-1 Person in water', template: 'person-in-water', position: [11.38, 59.11], loads: { swimmer: 1 } },
    ],
  }],
}

describe('an AI agent adds an asset type by configuration and dispatches it', () => {
  test('describe, make the scene, then situation, recommend and unit.order', async () => {
    const described = await ai('world.scenario-authoring.describe', { detail: 'authoring', packIds: ['einsatz'] })
    expect(described.status).toBe(200)
    expect(JSON.stringify(described.body.result.packs[0])).toContain('priorities')
    // What it reads keeps its own Run open to it (probe 5c) and names where icon ids come from.
    for (const words of ['declares no roles or sides', 'declaring roles makes the Run refuse AI', 'world.map.symbols']) expect(described.body.result.packs[0].description).toContain(words)
    const controllerOnly = (described.body.result.commands as ReadonlyArray<{ readonly id: string; readonly description: string }>).filter(command => command.description.includes('controller only'))
    expect(controllerOnly.map(command => [command.id, command.description.startsWith('In a Run that declares roles: controller only.')])).toEqual(
      ['world.einsatz.task.create', 'world.einsatz.unit.create', 'world.einsatz.unit.adjust'].map(id => [id, true]))
    // The guide says to choose a library type and set what differs, tags and public among them.
    const guide = (await ai('world.scenario-authoring.describe', { detail: 'semantic', packIds: ['einsatz'] })).body.result.packs[0].configuration.beforeStart as string
    for (const words of ['"dispatch-unit"', 'in the library\'s words', 'Set icon, tags and public', 'speed (m/s)', 'lexicon (a table)']) expect(guide).toContain(words)
    const created = await ai('world.scenario.create', { source: harbourRescue })
    expect(created.status).toBe(201)
    const resource = { resource: { workspaceId, moduleId: 'world', type: 'world.simulation-run', id: created.body.result.scene.id } }
    const situation = (await ai('world.einsatz.situation', {}, resource)).body.result as Situation
    expect(situation.units.map(unit => [unit.label, unit.typeLabel])).toEqual([['Boat 1', 'Rescue boat']])
    expect(situation.calls.map(call => [call.label, call.priority.code])).toEqual([['W-1 Person in water', 'U1']])
    expect(situation.sites.map(site => site.label)).toEqual(['Guest quay'])
    const recommendation = (await ai('world.einsatz.recommend', { taskId: 'task:piw-1' }, resource)).body.result as RecommendAnswer
    expect(recommendation.proposal?.order).toEqual({ units: ['unit:boat-1'], stops: [{ taskId: 'task:piw-1' }] })
    expect(recommendation.deliverTo).toMatchObject([{ unitId: 'unit:boat-1', sites: [{ siteId: 'site:quay' }] }])
    const ordered = await ai('world.einsatz.unit.order', recommendation.proposal!.order, resource)
    expect(ordered).toMatchObject({ status: 200, body: { result: { ok: true } } })
    const after = (await ai('world.einsatz.situation', {}, resource)).body.result as Situation
    expect(after.units[0]).toMatchObject({ plan: [{ verb: 'pick-up', label: 'W-1 Person in water' }], predictedDelivery: { siteId: 'site:quay' } })
  }, 120_000)

  test('a preset that names a group in a scene without sides is refused as the scene is saved: without sides a group makes no role', async () => {
    const [selection] = harbourRescue.packs
    const unsided = {
      ...harbourRescue, id: 'harbour-rescue-group-preset',
      roles: [{ id: 'desk', label: 'Desk', class: 'operator' }, { id: 'control', label: 'Control', class: 'controller' }],
      rolePresets: [{ id: 'all-boats', label: 'All boats', roles: ['desk', 'group:boats'] }],
      packs: [{ ...selection!, config: { ...selection!.config, groups: [{ id: 'boats', label: 'Boats', category: 'Crews' }] },
        items: selection!.items.map(item => item.id === 'unit:boat-1' ? { ...item, group: 'boats' } : item) }],
    }
    // The form holds it, as a group is a thing a person may play; compile, which every save runs, refuses it.
    const refused = await ai('world.scenario.create', { source: unsided })
    expect(refused.status).toBe(400)
    expect(JSON.stringify(refused.body)).toContain('role preset names an undeclared role: group:boats')
  }, 120_000)

  test('a type that leaves tags and public to a default, or speaks the plugin\'s own keys, is refused by name', async () => {
    const config = harbourRescue.packs[0]!.config, [boat, quay] = config.unitTypes
    const { tags: _, public: __, ...unsaid } = boat!.set
    const withBoat = (type: object) => ({ ...harbourRescue, id: 'harbour-rescue-refused', packs: [{ ...harbourRescue.packs[0]!, config: { ...config, unitTypes: [type, quay] } }] })
    const left = await ai('world.scenario.create', { source: withBoat({ ...boat, set: unsaid }) })
    // Refused as the scene is saved: the form asks the dispatch plugin whether each type is whole (faults).
    expect(left.status).toBe(422)
    expect(JSON.stringify(left.body)).toContain('neither it nor dispatch-unit states tags, which every unit type states; neither it nor dispatch-unit states public, which every unit type states')
    const engine = await ai('world.scenario.create', { source: withBoat({ ...boat, set: { ...boat!.set, speed: undefined, mobility: { speed: 12 } } }) })
    expect(engine.status).toBe(422)
    expect(JSON.stringify(engine.body)).toContain('types.rescue-boat.set.mobility: dispatch-unit offers icon, tags, public, ')
  }, 120_000)
})

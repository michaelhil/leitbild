import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'

/**
 * E.4, unpaid: an AI agent authors a new asset type with configuration only. It reads the authoring description and
 * makes a scene whose Einsatz configuration declares a rescue boat, a person-in-water template and a call. No code knows
 * the boat. A type of the scene's own, made from no component, has no place in the scene form yet, so making the scene
 * is refused, naming the type. It comes back as a round trip, made and then dispatched through situation, recommend and
 * unit.order, in place 3b's step 1 (work/architecture-2026-12-15/plan/FORM-NATIVE.md, Plan 1, step 1).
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
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }), scenarioDefinitions: [],
    compileScenarioDefinition: source => compileScenarioDefinition(source, assembly.packs, { routing }), scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs),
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
  world: { startsAt: '2026-09-03T12:00:00.000Z', environment: {} },
  view: { map: { center: [11.38, 59.12], zoom: 13 } },
  packs: [{
    id: 'einsatz',
    config: {
      priorities: [{ id: 'urgent', label: 'Urgent', code: 'U1', responseTargetS: 600 }, { id: 'routine', label: 'Routine', code: 'U2' }],
      loadClasses: [{ id: 'swimmer', label: 'Swimmer', code: 'S', noun: { one: 'swimmer', other: 'swimmers' } }],
      unitTypes: [
        { id: 'rescue-boat', label: 'Rescue boat', icon: 'life-buoy',
          components: { mobility: { mode: 'direct', speedMps: 12, mobilizeS: 30 }, service: { provides: ['water-rescue'], onSceneS: 120 }, carry: { capacity: 2, classes: ['swimmer'] } },
          standingOrders: { deliver: 'nearest-accepting', return: { afterIdleS: 60 } } },
        { id: 'quay', label: 'Quay', icon: 'anchor', public: true, components: { receiving: { accepts: ['swimmer'], slots: 1, handoverS: 60, accepting: true } } },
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

describe('an AI agent adds an asset type by configuration', () => {
  test('describe, then making the scene is refused for its own type, naming it, until the form holds it', async () => {
    const described = await ai('world.scenario-authoring.describe', { detail: 'authoring', packIds: ['einsatz'] })
    expect(described.status).toBe(200)
    expect(JSON.stringify(described.body.result.packs[0])).toContain('priorities')
    // What it reads keeps its own Run open to it (probe 5c) and names where icon ids come from.
    for (const words of ['declares no roles or sides', 'declaring roles makes the Run refuse AI', 'world.map.symbols']) expect(described.body.result.packs[0].description).toContain(words)
    const controllerOnly = (described.body.result.commands as ReadonlyArray<{ readonly id: string; readonly description: string }>).filter(command => command.description.includes('controller only'))
    expect(controllerOnly.map(command => [command.id, command.description.startsWith('In a Run that declares roles: controller only.')])).toEqual(
      ['world.einsatz.task.create', 'world.einsatz.unit.create', 'world.einsatz.unit.adjust'].map(id => [id, true]))
    const created = await ai('world.scenario.create', { source: harbourRescue })
    expect(created).toMatchObject({ status: 422, body: { error: { code: 'scene_form_refused', message: expect.stringContaining("rescue-boat: a type of the scene's own") } } })
  }, 120_000)
})

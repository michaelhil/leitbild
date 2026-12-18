// Role-Run fixtures for World core tests: the test-only fixture Pack, opted
// into role Runs, two otherwise identical scenes, one that declares roles and
// one that does not, and a sided scene whose ids and labels carry a per-run
// nonce.
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import type { Settings, Thing } from '@shared/components'
import type { ScenarioRole, ScenarioRolePreset, ScenarioSide } from '../../src/core/model/index.ts'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { scenarioAuthoringCatalogFor } from '../../src/core/scenarios/authoring.ts'
import { createScenarioRuntimeResolver } from '../../src/core/scenarios/runtime-resolver.ts'
import { compileScene } from '../../src/core/scenes/compile.ts'
import type { StoredScene } from '../../src/core/scenes/stored.ts'
import { createSimulationRunRegistry, type SimulationRunRegistry } from '../../src/core/simulation-runs/registry.ts'
import { createWorldModuleState } from '../../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import type { PackRuntimeAdapter } from '../../src/simulation/protocol.ts'
import { fixturePack } from './fixture-pack.ts'
import { createFixturePackRuntimeAdapter } from './fixture-runtime.ts'
import { sceneOf } from './scene.ts'

export const roleAwareFixturePack: WorldPack = { ...fixturePack, roleAware: true }

export const roleRunPacks: ReadonlyArray<WorldPack> = [roleAwareFixturePack]

export const declaredRoles: ReadonlyArray<ScenarioRole> = [
  { id: 'dispatch', label: 'Dispatcher', class: 'operator' },
  { id: 'field', label: 'Field lead', class: 'operator' },
  { id: 'control', label: 'Controller', class: 'controller' },
]

export const declaredPresets: ReadonlyArray<ScenarioRolePreset> = [{ id: 'solo', label: 'Solo operator', roles: ['dispatch', 'field'] }]

/** The fixture's scene without roles: a base, a unit at it, another beside it, a task. */
export const openScene = sceneOf({ id: 'open-run', label: 'Open Run', parts: {
  'site:base': { is: 'fixture-site', label: 'Base', at: { lon: 10.7387, lat: 59.9365 } },
  'unit:one': { is: 'fixture-unit', label: 'Unit One', set: { atObject: { to: 'site:base' }, speedMps: 15 } },
  'unit:two': { is: 'fixture-unit', label: 'Unit Two', at: { lon: 10.7707, lat: 59.9146 }, set: { speedMps: 15 } },
  'task:one': { is: 'fixture-task', label: 'Task One', at: { lon: 10.7874, lat: 59.946 }, set: { priority: 'high' } },
} })
/** Another scene of the fixture's: other things, or anything else of it. */
export const openSceneWith = (arranged: Partial<StoredScene['arranged']>, told: Partial<StoredScene['told']> = {}): StoredScene =>
  ({ arranged: { ...openScene.arranged, ...arranged }, told: { ...openScene.told, ...told } })

/** The same scene with the roles declared above and a preset that plays two of them. */
export const roleScene: StoredScene = openSceneWith({ id: 'role-run', label: 'Role Run', roles: {
  dispatch: { label: 'Dispatcher', class: 'operator', sees: 'all' },
  field: { label: 'Field lead', class: 'operator', sees: 'all' },
  control: { label: 'Controller', class: 'controller', sees: 'all' },
  solo: { label: 'Solo operator', plays: ['dispatch', 'field'] },
} })

/** An area of weather over the role Run, of the weather plugin, which is not role-aware: a plugin takes part in a scene
 *  by its things, so one with nothing there is refused before anything asks whether it is role-aware. */
export const weatherOverTheRun: Thing = { is: 'weather-area', label: 'Weather over the role Run', at: { lon: 10.75, lat: 59.93 } }

export const sides: ReadonlyArray<ScenarioSide> = [
  { id: 'red', label: 'Red', colour: '#c62828' },
  { id: 'blue', label: 'Blue', colour: '#1565c0' },
]

export const sidedRoles: ReadonlyArray<ScenarioRole> = [
  { id: 'red-lead', label: 'Red lead', class: 'operator', sees: ['red'] },
  { id: 'blue-lead', label: 'Blue lead', class: 'operator', sees: ['blue'] },
  { id: 'umpire', label: 'Umpire', class: 'operator', sees: 'all' },
  { id: 'control', label: 'Controller', class: 'controller', sees: 'all' },
]

/**
 * The ids and labels of a sided fixture Run. Each carries the nonce after a
 * name no other name starts with, so finding one in a message is exact.
 */
export const sidedNames = (nonce: string) => {
  const object = (kind: string, name: string) => ({ id: `${kind}:${name}-${nonce}`, label: `${name} ${nonce}` })
  return {
    depot: object('site', 'depot'),
    redUnit: object('unit', 'redunit'),
    redTask: object('task', 'redtask'),
    blueUnit: object('unit', 'blueunit'),
    blueTask: object('task', 'bluetask'),
    hidden: object('site', 'hiddensite'),
    redCued: object('unit', 'redcued'),
    blueCued: object('unit', 'bluecued'),
  }
}

/**
 * A scene with Red and Blue: each side's unit and task, a public depot, and a
 * site only truth roles see. Its opening shows guidance naming the depot; a minute in, one unit per side arrives.
 * Unsided, the same scene declares the same roles without sides or audiences,
 * so every role is a truth role.
 */
export const sidedScene = (nonce: string, options: { readonly sided: boolean } = { sided: true }): StoredScene => {
  const names = sidedNames(nonce)
  const audienceOf = (audience: 'public' | ReadonlyArray<string>) => options.sided ? { audience } : {}
  const thing = (is: string, name: { readonly id: string; readonly label: string }, audience: 'public' | ReadonlyArray<string>, [lon, lat]: readonly [number, number], set: Settings = {}): Record<string, Thing> =>
    ({ [name.id]: { is, label: name.label, at: { lon, lat }, set: { ...audienceOf(audience), ...set } } })
  const arrives = (name: { readonly id: string; readonly label: string }, side: string, crew: string, position: readonly [number, number]) =>
    ({ at: 60, do: [{ tell: 'create-item', by: 'fixture', with: { item: { type: 'unit', id: name.id, label: name.label, position, speedMps: 10, crew, ...audienceOf([side]) } } }] })
  return sceneOf({
    id: options.sided ? 'sided-run' : 'unsided-run',
    label: options.sided ? 'Sided Run' : 'Unsided Run',
    conditions: { authority: [{ roleId: 'red-lead', crews: ['alpha'] }, { roleId: 'blue-lead', crews: ['bravo'] }] },
    parts: {
      ...thing('fixture-site', names.depot, 'public', [10.75, 59.93]),
      ...thing('fixture-unit', names.redUnit, ['red'], [10.80, 59.95], { speedMps: 12, crew: 'alpha' }),
      ...thing('fixture-task', names.redTask, ['red'], [10.79, 59.94], { priority: 'high' }),
      ...thing('fixture-unit', names.blueUnit, ['blue'], [10.70, 59.91], { speedMps: 12, crew: 'bravo' }),
      ...thing('fixture-task', names.blueTask, ['blue'], [10.71, 59.92], { priority: 'normal' }),
      ...thing('fixture-site', names.hidden, [], [10.76, 59.94]),
    },
    roles: Object.fromEntries(sidedRoles.map(({ id, label, class: kind, sees }) => [id, { label, class: kind, sees: options.sided ? sees! : 'all' }])),
    ...(options.sided && { sides: Object.fromEntries(sides.map(({ id, ...side }) => [id, side])) }),
    events: {
      'red-arrives': arrives(names.redCued, 'red', 'alpha', [10.81, 59.96]),
      'blue-arrives': arrives(names.blueCued, 'blue', 'bravo', [10.69, 59.90]),
    },
  }, { says: [{ event: 'opening', at: 0, place: 0, guidance: { id: 'brief', title: 'Brief', message: 'Hold the depot.', objectIds: [names.depot.id] } }] })
}

export const compileWithRolePacks = async (stored: StoredScene, packs: ReadonlyArray<WorldPack> = roleRunPacks) =>
  await compileScene(stored, packs, { routing: createDirectRoutingAdapter() })

const authoring = (packs: ReadonlyArray<WorldPack>, extraScenes: ReadonlyArray<StoredScene> = [], runtimeAdapters: ReadonlyArray<PackRuntimeAdapter> = []) => ({
  scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs }),
  // The fixture's own two scenes are prepared when their plugin is here; a test's own scenes always are.
  preparedScenes: [...(packs.some(pack => pack.descriptor.id === fixturePack.descriptor.id) ? [roleScene, openScene] : []), ...extraScenes],
  compileScene: (stored: StoredScene) => compileWithRolePacks(stored, packs),
  scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(packs),
  runtimeAdapters: [createFixturePackRuntimeAdapter(), ...runtimeAdapters],
})

export const createRoleRunRegistry = async (extraScenes: ReadonlyArray<StoredScene> = []): Promise<SimulationRunRegistry> =>
  createSimulationRunRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir: await mkdtemp(join(tmpdir(), 'leitbild-role-runs-')),
    workspaceId: newWorkspaceId(),
    ...authoring(roleRunPacks, extraScenes),
  })

/** Workspaces whose Packs are the role-aware fixture Pack, plus any a test adds to compile against and the runtimes those run on. */
export const createRoleRunWorkspaces = async (
  packs: ReadonlyArray<WorldPack> = roleRunPacks,
  extraScenes: ReadonlyArray<StoredScene> = [],
  runtimeAdapters: ReadonlyArray<PackRuntimeAdapter> = [],
): Promise<{ readonly workspaces: WorldWorkspaceRuntimeRegistry; readonly dataDir: string }> => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-role-workspaces-'))
  return {
    dataDir,
    workspaces: createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }), ...authoring(packs, extraScenes, runtimeAdapters) }),
  }
}

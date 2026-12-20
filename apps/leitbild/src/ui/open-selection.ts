// What the Workspace page keeps open (the scene in `?world`, the conversation
// in `?agents`, Planning in `?planning`) once it has read the Workspace's
// Resources. A scene, plan or room the list no longer holds closes (deleted here
// or elsewhere), but only when its Module answered: a Module that failed to
// answer never closes what it owns. A room that does not serve the open scene
// closes too. A scene and Planning open together are the scene with its plans
// shown in place of its simulation.

import { definitionIdSchema, resourceIdSchema, type ModuleQueryOutcome, type ModuleResourceDescriptor } from '@leitbild/contracts'
import { roomServesScene } from './scene-room-scope.ts'

export interface OpenSelection {
  readonly world: string | null
  readonly agents: string | null
  readonly agentsVisible: boolean
  readonly planning?: string | null
}

export const planningDemoQuery = (selection: URLSearchParams): string | null => {
  if (selection.get('planning') !== 'demo') return null
  const definition = definitionIdSchema.safeParse(selection.get('definition'))
  const scene = resourceIdSchema.safeParse(selection.get('scene'))
  if (!definition.success || !scene.success) return null
  const option = resourceIdSchema.safeParse(selection.get('option'))
  return new URLSearchParams({ demo: definition.data, scene: scene.data, ...(option.success ? { option: option.data } : {}) }).toString()
}

/**
 * The scene (`world`) and Planning (`planning`) an address opens. Both together
 * are the scene with its plans shown. The guided demo (`planning=demo`) is
 * Planning's own page about its scene (`scene`): it opens no scene in the page.
 */
export const addressedSceneAndPlanning = (selection: URLSearchParams): { readonly world: string | null; readonly planning: string | null } => {
  const planning = selection.get('planning')
  return { world: planning === 'demo' ? null : selection.get('world'), planning }
}

/**
 * The Planning frame's query, or null when Planning does not show. The guided
 * demo keeps its own query. Otherwise it names the scene the plans show beside
 * (`scene`, without `demo`), the open plan (`plan`; none for the Library) and the
 * Assistant's room while that shows beside them (`agents`).
 */
export const planningFrameQuery = (open: {
  readonly planning: string | null
  /** The guided demo's query (planningDemoQuery), null when the address holds none. */
  readonly demoQuery: string | null
  readonly world: string | null
  /** The room shown beside Planning, null when none shows. */
  readonly agents: string | null
}): string | null => {
  if (open.planning === null) return null
  let query: URLSearchParams
  if (open.planning === 'demo') {
    if (open.demoQuery === null) return null
    query = new URLSearchParams(open.demoQuery)
  } else {
    query = new URLSearchParams()
    if (open.world !== null) query.set('scene', open.world)
    if (open.planning !== 'library') query.set('plan', open.planning)
  }
  if (open.agents !== null) query.set('agents', open.agents)
  return query.toString()
}

export const keptSelection = (
  selection: OpenSelection,
  resources: ReadonlyArray<ModuleResourceDescriptor>,
  modules: ReadonlyArray<ModuleQueryOutcome>,
): OpenSelection => {
  const answered = (moduleId: string): boolean => !modules.some(outcome => outcome.moduleId === moduleId && outcome.status === 'failed')
  const scene = resources.find(resource => resource.ref.type === 'world.scene' && resource.ref.id === selection.world)
  const room = resources.find(resource => resource.ref.type === 'agents.room' && resource.ref.id === selection.agents)
  const world = selection.world !== null && scene === undefined && answered('world') ? null : selection.world
  const roomGone = selection.agents !== null && room === undefined && answered('agents')
  const roomOutsideScene = scene !== undefined && room !== undefined && !roomServesScene(room, scene)
  const planning = selection.planning === 'library' || selection.planning === 'demo'
    ? modules.some(module => module.moduleId === 'planning') ? selection.planning : null
    : selection.planning !== undefined && selection.planning !== null
      && !resources.some(resource => resource.ref.type === 'planning.plan' && resource.ref.id === selection.planning)
      && answered('planning') ? null : selection.planning
  const planningSelection = 'planning' in selection ? { planning: planning ?? null } : {}
  return roomGone || roomOutsideScene
    ? { world, agents: null, agentsVisible: false, ...planningSelection }
    : { world, agents: selection.agents, agentsVisible: selection.agentsVisible, ...planningSelection }
}

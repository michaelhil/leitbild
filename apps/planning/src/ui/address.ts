// Planning's place in the Workspace page. The Host gives Planning its frame address; every address Planning
// builds for the Host's page keeps the scene Planning is shown beside, so no link leaves that scene.
import { resourceIdSchema, workspaceOpenMessageSchema, type WorkspaceOpenMessage } from '@leitbild/contracts'

export interface PlanningQuery {
  readonly plan: string | null
  readonly demo: string | null
  /** The guided demo's scene: `scene` given with `demo`. */
  readonly demoScene: string | null
  /** The scene Planning is shown beside: `scene` given without `demo`. */
  readonly besideScene: string | null
  /** `scene` was given without `demo` but names no scene: Planning says so, never shows all plans instead. */
  readonly unreadableScene: boolean
  readonly agents: string | null
  readonly option: string | null
}

const resourceId = (value: string | null): string | null => {
  const parsed = resourceIdSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/** Reads the Planning frame's query, as the Host builds it. */
export const readPlanningQuery = (search: string): PlanningQuery => {
  const query = new URLSearchParams(search)
  const demo = query.get('demo')
  const scene = resourceId(query.get('scene'))
  return {
    plan: query.get('plan'),
    demo,
    demoScene: demo === null ? null : scene,
    besideScene: demo === null ? scene : null,
    unreadableScene: demo === null && query.get('scene') !== null && scene === null,
    agents: resourceId(query.get('agents')),
    option: resourceId(query.get('option')),
  }
}

/**
 * The Host's addresses Planning links to. Beside a scene each one names it as `world`; a plan linked to another
 * scene opens beside that one. The open Assistant conversation (`agents`) is kept on each, as before.
 */
export const createHostAddresses = (workspaceId: string, query: Pick<PlanningQuery, 'agents' | 'besideScene'>) => {
  const path = `/workspaces/${encodeURIComponent(workspaceId)}`
  const room = query.agents === null ? {} : { agents: query.agents }
  const at = (fields: Readonly<Record<string, string>>): string => {
    const selection = new URLSearchParams({ ...room, ...fields })
    return `${path}${selection.size === 0 ? '' : `?${selection}`}`
  }
  return {
    /** The Workspace page with Planning's selection ('library' or a plan id), beside the scene when there is one. */
    workspace: (planning?: string): string => at({ ...(query.besideScene === null ? {} : { world: query.besideScene }), ...(planning === undefined ? {} : { planning }) }),
    /** A plan beside the scene it is linked to. */
    planBeside: (plan: string, scene: string): string => at({ world: scene, planning: plan }),
    /** A scene's map, at an object, element or option: the guided demo pages' links. */
    world: (scene: string, objectId?: string, elementId?: string, option?: string): string =>
      at({ world: scene, ...(objectId === undefined ? {} : { focus: objectId }), ...(elementId === undefined ? {} : { element: elementId }), ...(option === undefined ? {} : { option }) }),
  }
}

/**
 * How Planning moves the Host's page to an address. Beside a scene, inside the Host's frame, it asks the Host to
 * show the address in place, so the scene's simulation kept behind the plans is not loaded again; the Host
 * accepts the message only from the frame it shows and only for its own Workspace. Beside no scene, and on the
 * guided demo pages, the Host page loads the address, as before.
 */
export const createGo = (besideScene: string | null, ports: {
  /** Planning is shown in a Host frame, not as a page of its own. */
  readonly framed: boolean
  readonly post: (message: WorkspaceOpenMessage) => void
  readonly assign: (address: string) => void
}) => (address: string): void => {
  if (besideScene !== null && ports.framed) ports.post(workspaceOpenMessageSchema.parse({ type: 'leitbild:workspace-open', address }))
  else ports.assign(address)
}

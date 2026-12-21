// Planning's place on the scene page. The Host gives Planning its frame address: `session` is the World session the
// plans are shown beside, `scene` the scene that session is of. Every address Planning builds for the Host's page is
// a scene page address that keeps both, so no link leaves that session.
import { resourceIdSchema, workspaceOpenMessageSchema, type WorkspaceOpenMessage } from '@leitbild/contracts'

export interface PlanningQuery {
  readonly plan: string | null
  readonly demo: string | null
  /** The scene the page shows (`scene`): the Host addresses name it. */
  readonly scene: string | null
  /** The guided demo's session: `session` given with `demo`. */
  readonly demoScene: string | null
  /** The session Planning is shown beside: `session` given without `demo`. */
  readonly besideScene: string | null
  /** `session` was given without `demo` but names no session: Planning says so, never shows all plans instead. */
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
  const session = resourceId(query.get('session'))
  const scene = query.get('scene')
  return {
    plan: query.get('plan'),
    demo,
    scene: scene === '' ? null : scene,
    demoScene: demo === null ? null : session,
    besideScene: demo === null ? session : null,
    unreadableScene: demo === null && query.get('session') !== null && session === null,
    agents: resourceId(query.get('agents')),
    option: resourceId(query.get('option')),
  }
}

/**
 * The Host's addresses Planning links to: scene page addresses (`/?scene=<S>&session=<R>&…`). A plan linked to
 * another session opens beside that one. The open Assistant conversation (`agents`) is kept on each. Shown alone,
 * outside a scene page, Planning links to its own page and World's.
 */
export const createHostAddresses = (workspaceId: string, query: Pick<PlanningQuery, 'agents' | 'besideScene' | 'scene'>) => {
  const room = query.agents === null ? {} : { agents: query.agents }
  const own = `/workspaces/${encodeURIComponent(workspaceId)}`
  const at = (session: string | null, fields: Readonly<Record<string, string>>): string => {
    if (query.scene === null) {
      if (fields.planning !== undefined) return `${own}/planning${fields.planning === 'library' ? '' : `?${new URLSearchParams({ plan: fields.planning })}`}`
      const { planning: _, ...world } = fields
      const words = new URLSearchParams(world)
      return session === null ? `${own}/planning` : `${own}/world/scenes/${encodeURIComponent(session)}${words.size === 0 ? '' : `?${words}`}`
    }
    return `/?${new URLSearchParams({ scene: query.scene, ...(session === null ? {} : { session }), ...room, ...fields })}`
  }
  return {
    /** The scene page with Planning's selection ('library' or a plan id), beside the session. */
    workspace: (planning?: string): string => at(query.besideScene, planning === undefined ? {} : { planning }),
    /** A plan beside the session it is linked to. */
    planBeside: (plan: string, session: string): string => at(session, { planning: plan }),
    /** A session's map, at an object, element or option: the guided demo pages' links. */
    world: (session: string, objectId?: string, elementId?: string, option?: string): string =>
      at(session, { ...(objectId === undefined ? {} : { focus: objectId }), ...(elementId === undefined ? {} : { element: elementId }), ...(option === undefined ? {} : { option }) }),
  }
}

/**
 * How Planning moves the Host's page to an address. Beside a session, inside the Host's frame, it asks the Host to
 * show the address in place, so the session's simulation kept behind the plans is not loaded again; the Host
 * accepts the message only from the frame it shows and only for its own scene. Beside no session, and on the
 * guided demo pages, the Host page loads the address.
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

import { workspaceIdSchema } from './ids.ts'

/**
 * The one Workspace that holds every session: each playing copy of a scene,
 * whether a scene page, an agent or a screen on another site started it. A
 * scene or session link carries no Workspace. The Host creates it at start-up
 * when it is missing and keeps it, so its id is the same on every installation
 * and other sites may name it in their settings.
 */
export const RESERVED_WORKSPACE = Object.freeze({
  id: workspaceIdSchema.parse('ff425285-7069-458c-82f1-da40271b0d35'),
  name: 'External screens',
})

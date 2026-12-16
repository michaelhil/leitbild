import type {
  ModuleResourceDescriptor,
  WorkspaceResourceReference,
  WorkspaceRoomScope,
} from '@leitbild/contracts'

export const sameResource = (left: WorkspaceResourceReference, right: WorkspaceResourceReference): boolean =>
  left.workspaceId === right.workspaceId
  && left.moduleId === right.moduleId
  && left.type === right.type
  && left.id === right.id

/**
 * Whether a World Run has roles, as its catalog summary publishes them:
 * those its Definition declares and those a Pack derives at compile, such as
 * one per group of units, so a Definition declaring only a Controller and
 * groups counts too. Such a Run offers no Run Assistant: every screen of a
 * Run shares one Room, which would carry one side's picture to another, and
 * AI is refused there.
 */
export const runDeclaresRoles = (run: ModuleResourceDescriptor): boolean => run.summary.some(item => item.key === 'roles')

const scopeLinks = (room: ModuleResourceDescriptor) => room.links.filter(link => link.rel.startsWith('scope-'))

/**
 * A Room's scope kind as its catalog links publish it. Agents publishes no
 * scope link for a Workspace scope and one `scope-resource` link for a
 * Resource scope.
 */
export const roomScopeKind = (room: ModuleResourceDescriptor): WorkspaceRoomScope['kind'] =>
  scopeLinks(room).length === 0 ? 'workspace' : 'resource'

/**
 * Whether a Room may serve beside this Run: its scope must contain the Run.
 * A scope link other than the Run's own `scope-resource` selects no Run.
 */
export const roomSelectsRun = (room: ModuleResourceDescriptor, run: ModuleResourceDescriptor): boolean => {
  if (room.ref.workspaceId !== run.ref.workspaceId) return false
  const scope = scopeLinks(room)
  return scope.length === 0 || scope.some(link => link.rel === 'scope-resource' && sameResource(link.ref, run.ref))
}

/** Whether a Room is scoped to exactly this Run. */
export const roomScopedToRun = (room: ModuleResourceDescriptor, run: ModuleResourceDescriptor): boolean =>
  roomScopeKind(room) === 'resource' && roomSelectsRun(room, run)

/**
 * Whether a Room may stay open beside this Run: the Run must offer a Run
 * Assistant, having no roles, and the Room's scope must contain it. A
 * Workspace-scoped Room selects every Run of its Workspace, a role Run too,
 * so the Host keeps a Room beside a Run only when this holds.
 */
export const roomServesRun = (room: ModuleResourceDescriptor, run: ModuleResourceDescriptor): boolean =>
  !runDeclaresRoles(run) && roomSelectsRun(room, run)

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
 * Whether a scene has roles, as its catalog summary publishes them:
 * those its Definition declares and those a plugin derives at compile, such as
 * one per group of units, so a Definition declaring only a Controller and
 * groups counts too. Such a scene offers no scene Assistant: every screen of a
 * scene shares one Room, which would carry one side's picture to another, and
 * AI is refused there.
 */
export const sceneDeclaresRoles = (scene: ModuleResourceDescriptor): boolean => scene.summary.some(item => item.key === 'roles')

const scopeLinks = (room: ModuleResourceDescriptor) => room.links.filter(link => link.rel.startsWith('scope-'))

/**
 * A Room's scope kind as its catalog links publish it. Agents publishes no
 * scope link for a Workspace scope and one `scope-resource` link for a
 * Resource scope.
 */
export const roomScopeKind = (room: ModuleResourceDescriptor): WorkspaceRoomScope['kind'] =>
  scopeLinks(room).length === 0 ? 'workspace' : 'resource'

/**
 * Whether a Room may serve beside this scene: its scope must contain the scene.
 * A scope link other than the scene's own `scope-resource` selects no scene.
 */
export const roomSelectsScene = (room: ModuleResourceDescriptor, scene: ModuleResourceDescriptor): boolean => {
  if (room.ref.workspaceId !== scene.ref.workspaceId) return false
  const scope = scopeLinks(room)
  return scope.length === 0 || scope.some(link => link.rel === 'scope-resource' && sameResource(link.ref, scene.ref))
}

/** Whether a Room is scoped to exactly this scene. */
export const roomScopedToScene = (room: ModuleResourceDescriptor, scene: ModuleResourceDescriptor): boolean =>
  roomScopeKind(room) === 'resource' && roomSelectsScene(room, scene)

/**
 * Whether a Room may stay open beside this scene: the scene must offer a scene
 * Assistant, having no roles, and the Room's scope must contain it. A
 * Workspace-scoped Room selects every scene of its Workspace, a role scene too,
 * so the Host keeps a Room beside a scene only when this holds.
 */
export const roomServesScene = (room: ModuleResourceDescriptor, scene: ModuleResourceDescriptor): boolean =>
  !sceneDeclaresRoles(scene) && roomSelectsScene(room, scene)

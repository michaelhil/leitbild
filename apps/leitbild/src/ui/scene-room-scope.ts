import type { ModuleResourceDescriptor, WorkspaceResourceReference } from '@leitbild/contracts'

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

/**
 * Whether a Room serves beside this session: it is scoped to exactly this session (`scope-resource`). Every session
 * lives in the one Workspace, so a Workspace-scoped Room (a wiki or guide conversation) spans all of them and serves
 * none; a scope link other than the session's own selects none either.
 */
export const roomSelectsScene = (room: ModuleResourceDescriptor, scene: ModuleResourceDescriptor): boolean =>
  room.ref.workspaceId === scene.ref.workspaceId
  && room.links.some(link => link.rel === 'scope-resource' && sameResource(link.ref, scene.ref))

/**
 * Whether a Room may stay open beside this session: the session must offer a scene Assistant, having no roles,
 * and the Room must be scoped to it.
 */
export const roomServesScene = (room: ModuleResourceDescriptor, scene: ModuleResourceDescriptor): boolean =>
  !sceneDeclaresRoles(scene) && roomSelectsScene(room, scene)

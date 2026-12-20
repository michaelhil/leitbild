import { audienceRefusalCodes, deleteObjectCommandKind, roleClassForRoleSet, seesForRoleSet, viewerForRoleSet, type RoleClass, type RoleSees, type SceneRoles, type SceneViewer } from '../model/index.ts'
import type { Actor } from './actors.ts'

/**
 * Core gates of a scene that declares roles. Each refusal carries its own code
 * so a caller can tell them apart; a scene without roles never reaches them.
 * A scene that declares sides adds the side-view gate and its audience checks.
 */
export const roleGateCodes = [
  'role_required',
  'unknown_role',
  'role_controller_only',
  'ai_role_scene_unsupported',
  'role_view_not_supported',
  ...audienceRefusalCodes,
] as const
export type RoleGateCode = typeof roleGateCodes[number]

export type RoleGateRefusal = Error & {
  readonly code: RoleGateCode
  readonly status: 400 | 403 | 409
  readonly details?: Readonly<Record<string, unknown>>
}

const statusFor = (code: RoleGateCode): RoleGateRefusal['status'] =>
  code === 'unknown_role' || code === 'audience_required' || code === 'audience_undeclared_side' ? 400
    : code === 'audience_changed' ? 409
      : 403

export const roleGateRefusal = (
  code: RoleGateCode,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): RoleGateRefusal => Object.assign(new Error(message), { code, status: statusFor(code), ...(details === undefined ? {} : { details }) })

export const isRoleGateRefusal = (error: unknown): error is RoleGateRefusal =>
  error instanceof Error
  && 'code' in error
  && (roleGateCodes as ReadonlyArray<unknown>).includes((error as { readonly code: unknown }).code)

/** A sided scene's refusal of an object for its audience. */
export const isAudienceRefusal = (error: unknown): error is RoleGateRefusal =>
  isRoleGateRefusal(error) && (audienceRefusalCodes as ReadonlyArray<string>).includes(error.code)

/** Who a call or connection plays in a scene. */
export type ScenePerspective =
  | { readonly kind: 'open' }
  | { readonly kind: 'unroled' }
  | { readonly kind: 'roles'; readonly roleIds: ReadonlyArray<string>; readonly roleClass: RoleClass }

/** World-direct REST and the WebSocket upgrade carry a screen's role set here. */
export const roleSetParameter = 'roles'

/** `roles=a,b` as role ids; null when the parameter is absent. */
export const parseRoleSetParameter = (raw: string | null): ReadonlyArray<string> | null =>
  raw === null ? null : raw.split(',').map(value => value.trim()).filter(value => value.length > 0)

/**
 * The perspective a requested role set gives in a scene. A scene without roles is
 * open mode and refuses any role set; a role scene refuses role ids it does not
 * declare and orders the held set as the scene declares it.
 */
export const resolveScenePerspective = (
  declaration: SceneRoles | null,
  requested: ReadonlyArray<string> | null,
): ScenePerspective => {
  if (declaration === null) {
    if (requested === null) return { kind: 'open' }
    throw roleGateRefusal('unknown_role', 'This scene declares no roles', { unknownRoleIds: [...requested], declaredRoleIds: [] })
  }
  if (requested === null || requested.length === 0) return { kind: 'unroled' }
  const declaredIds = declaration.roles.map(role => role.id)
  const unknownRoleIds = [...new Set(requested.filter(roleId => !declaredIds.includes(roleId)))]
  if (unknownRoleIds.length > 0) {
    throw roleGateRefusal('unknown_role', `This scene does not declare the role${unknownRoleIds.length === 1 ? '' : 's'} ${unknownRoleIds.join(', ')}`, { unknownRoleIds, declaredRoleIds: declaredIds })
  }
  const roleIds = declaredIds.filter(roleId => requested.includes(roleId))
  return { kind: 'roles', roleIds, roleClass: roleClassForRoleSet(declaration, roleIds) }
}

export const roleRequiredRefusal = (): RoleGateRefusal =>
  roleGateRefusal('role_required', 'This scene declares roles; pick a role to use it')

export const assertHoldsRole = (perspective: ScenePerspective): void => {
  if (perspective.kind === 'unroled') throw roleRequiredRefusal()
}

/** Delete, signal and reset need a controller-class role in a role scene. */
export const assertControllerRole = (perspective: ScenePerspective, action: string): void => {
  assertHoldsRole(perspective)
  if (perspective.kind === 'roles' && perspective.roleClass !== 'controller') {
    throw roleGateRefusal('role_controller_only', `${action} needs a controller role`, { roleIds: [...perspective.roleIds] })
  }
}

/** What a perspective sees: everything in open mode, else its role set's union. */
export const seesOfPerspective = (declaration: SceneRoles | null, perspective: ScenePerspective): RoleSees =>
  declaration === null || perspective.kind !== 'roles' ? 'all' : seesForRoleSet(declaration, perspective.roleIds)

/**
 * The viewer core stamps for plugins on an actor's queries and commands: the
 * role set the actor's connection holds. Open mode and the scene timeline
 * have none.
 */
export const viewerForActor = (declaration: SceneRoles | null, actor: Actor): SceneViewer | undefined =>
  declaration === null || actor.roleIds === undefined ? undefined : viewerForRoleSet(declaration, actor.roleIds)

export const roleViewNotSupportedRefusal = (what: string): RoleGateRefusal =>
  roleGateRefusal('role_view_not_supported', `${what} is not offered to a role that sees only some sides`)

/** The Actor a perspective plays: its role set and its class mapped onto Actor.role. */
export const actorForPerspective = (actor: Actor, perspective: ScenePerspective): Actor =>
  perspective.kind === 'roles' ? { ...actor, role: perspective.roleClass, roleIds: perspective.roleIds } : actor

/**
 * The gate every scene-scoped Capability passes in a role scene. The scene
 * timeline acts as the system actor and passes; AI callers are refused, since
 * one shared Assistant would carry one role's view to another.
 */
export const assertSceneCapabilityAllowed = (declaration: SceneRoles | null, actor: Actor, capabilityId: string): void => {
  if (declaration === null || actor.role === 'system') return
  if (actor.role === 'ai_agent') throw aiRoleSceneRefusal()
  const perspective = resolveScenePerspective(declaration, actor.roleIds ?? null)
  assertHoldsRole(perspective)
  if (capabilityId === deleteObjectCommandKind) assertControllerRole(perspective, 'Deleting an object')
}

export const aiRoleSceneRefusal = (): RoleGateRefusal =>
  roleGateRefusal('ai_role_scene_unsupported', 'AI is not supported in scenes that declare roles')

/**
 * scene-scoped Host-broker Capabilities a person may call in a role scene without
 * a role, because the Host carries none: the honour clock, copy, rename,
 * delete and arranging (authoring outside play).
 */
export const roleSceneOpenCapabilityIds: ReadonlySet<string> = new Set([
  'world.scene.execution.read',
  'world.scene.execution.set',
  'world.scene.execution.advance',
  'world.scene.copy',
  'world.scene.rename',
  'world.scene.delete',
  'world.scene.arrange',
])

/** The scene control a role scene does not offer: Inspect. */
export const hiddenInRoleScene = (capabilityId: string): boolean => capabilityId === 'world.scene.inspect'

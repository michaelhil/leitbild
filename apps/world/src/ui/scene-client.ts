import type { SceneId } from '../core/model/index.ts'
import type {
  CapabilityInvocationResponse,
  SceneResponse,
  ScenePlaybackState,
} from './types.ts'
import { recordCapabilityQueryDiagnostics } from './internal-diagnostics.ts'
import { activeWorkspaceId, workspaceApiPath } from './workspace-context.ts'
import { withActiveRoleSet } from './roles/role-session.ts'
import { sharedSceneRead, type SharedReadPorts } from './app/shared-scene-read.ts'
import { operationalObjectSchema, type ObjectId, type OperationalObject, type SceneRoles } from '../core/model/index.ts'

/** A scene page reads the Compiled scene's declarations only: it works from the snapshot's objects (core/api/scene-routes.ts). */
const sceneRead = (path: string): string => withActiveRoleSet(`${path}?scene=declarations`)

/** A World API refusal with its structured code, e.g. role_required. */
export type WorldApiError = Error & { readonly code?: string }

export const worldApiErrorCode = (error: unknown): string | undefined =>
  error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : undefined

export interface SceneCapabilityRequest {
  readonly capabilityId: string
  readonly input: unknown
  readonly expectedRevision?: number
  readonly idempotencyKey?: string
}

export interface SceneRequestOptions {
  readonly signal?: AbortSignal
}

const readJsonResponse = async <T>(
  response: Response,
  failureMessage: string,
): Promise<T> => {
  const text = await response.text()
  if (!response.ok) {
    let detail: string | undefined
    let code: string | undefined
    try {
      const parsed = JSON.parse(text) as { readonly error?: { readonly message?: unknown; readonly code?: unknown } }
      if (typeof parsed.error?.message === 'string') detail = parsed.error.message
      if (typeof parsed.error?.code === 'string') code = parsed.error.code
    } catch { /* Non-JSON errors retain the stable client message. */ }
    const error: WorldApiError = new Error(detail ?? `${failureMessage}: ${response.status}`)
    throw code === undefined ? error : Object.assign(error, { code })
  }
  return JSON.parse(text) as T
}

export const joinScene = async (
  sceneId: SceneId,
): Promise<SceneResponse> => {
  const response = await fetch(sceneRead(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}`)), {
    cache: 'no-store',
  })
  return await readJsonResponse<SceneResponse>(response, 'scene join failed')
}

/**
 * The join shared with the other pages of this browser that join the same scene at once (app/shared-scene-read.ts): the
 * screens of a framing site, which take one read of the scene instead of one each.
 */
export const joinSceneShared = async (
  sceneId: SceneId,
  ports: SharedReadPorts,
): Promise<SceneResponse> => {
  const text = await sharedSceneRead({
    name: `${activeWorkspaceId()}:${sceneId}:join`,
    ports,
    read: async () => {
      const response = await fetch(sceneRead(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}`)), { cache: 'no-store' })
      if (!response.ok) await readJsonResponse(response, 'scene join failed')
      return await response.text()
    },
  })
  return JSON.parse(text) as SceneResponse
}

/**
 * An external screen's page starts its session, or joins it as it stands (core/api/scene-store-api.ts): the session the
 * framing site named, of the scene it named. The page joins it next.
 */
export const startNamedSession = async (scene: string, session: SceneId): Promise<void> => {
  const response = await fetch(`/api/scenes/${encodeURIComponent(scene)}/sessions`, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session }),
  })
  await readJsonResponse(response, 'The screen\'s session could not be started')
}

/** The scene a session was made from: its stored arrangement's id, read without loading the session. */
export const sceneOfSession = async (session: SceneId): Promise<string> => {
  const response = await fetch(workspaceApiPath(`/scenes/${encodeURIComponent(session)}/arrangement`), { cache: 'no-store' })
  const body = await readJsonResponse<{ readonly scene: { readonly arranged: { readonly id: string } } }>(response, 'The session could not be read')
  return body.scene.arranged.id
}

/** A session's link on the Host's scene page, with the page's other words (focus, surface). */
export const sessionLink = (scene: string, session: SceneId, words: Readonly<Record<string, string>>): string =>
  `/?${new URLSearchParams({ scene, session, ...words })}`

export const syncSceneSnapshot = async (
  sceneId: SceneId,
): Promise<SceneResponse> => {
  const response = await fetch(sceneRead(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/snapshot`)), { cache: 'no-store' })
  return await readJsonResponse<SceneResponse>(response, 'snapshot sync failed')
}

export const resetScene = async (
  sceneId: SceneId,
): Promise<SceneResponse> => {
  const response = await fetch(sceneRead(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/reset`)), {
    method: 'POST',
  })
  return await readJsonResponse<SceneResponse>(response, 'scene reset failed')
}

export const deleteScene = async (
  sceneId: SceneId,
): Promise<{ readonly id: SceneId; readonly deleted: true }> => {
  const response = await fetch(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}`), {
    method: 'DELETE',
  })
  return await readJsonResponse<{ readonly id: SceneId; readonly deleted: true }>(response, 'scene delete failed')
}

export const invokeSceneCapability = async (
  sceneId: SceneId,
  invocation: SceneCapabilityRequest,
): Promise<CapabilityInvocationResponse> => {
  const response = await fetch(withActiveRoleSet(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/capabilities/${encodeURIComponent(invocation.capabilityId)}/invoke`)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: invocation.input,
      ...(invocation.expectedRevision === undefined ? {} : { expectedRevision: invocation.expectedRevision }),
      ...(invocation.idempotencyKey === undefined ? {} : { idempotencyKey: invocation.idempotencyKey }),
    }),
  })
  return await readJsonResponse<CapabilityInvocationResponse>(response, 'capability invocation failed')
}

/** The public presence of a scene; a role scene adds its roles and how many screens hold each. */
export interface ScenePresence {
  readonly sceneId: SceneId
  readonly title: string
  readonly roles?: SceneRoles & { readonly holders: Readonly<Record<string, number>> }
}

export const fetchScenePresence = async (sceneId: SceneId): Promise<ScenePresence> => {
  const response = await fetch(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/presence`), { cache: 'no-store' })
  return await readJsonResponse<ScenePresence>(response, 'presence fetch failed')
}

export const fetchSceneExecution = async (sceneId: SceneId): Promise<ScenePlaybackState> => {
  const workspaceId = activeWorkspaceId()
  const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/capabilities/world.scene.execution.read/invoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: sceneId },
      input: {},
      actor: { kind: 'human' },
    }),
  })
  return (await readJsonResponse<{ readonly result: ScenePlaybackState }>(response, 'execution status failed')).result
}

/**
 * One object as the scene holds it (world.scene.read-object), for a reader that needs what the scene read leaves
 * out of its page form: a physical layout's scene source when its scene loads. Physical layouts exist only in scenes
 * without roles, where this Workspace Capability answers people.
 */
export const readSceneObject = async (sceneId: SceneId, objectId: ObjectId): Promise<OperationalObject> => {
  const workspaceId = activeWorkspaceId()
  const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/capabilities/world.scene.read-object/invoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: sceneId },
      input: { objectId },
      actor: { kind: 'human' },
    }),
  })
  // Validated in full; the cast only states the parsed optional keys as the model type does.
  const object = operationalObjectSchema.parse((await readJsonResponse<{ readonly result: unknown }>(response, 'object read failed')).result) as OperationalObject
  if (object.id !== objectId) throw new Error(`The scene answered object ${object.id} for ${objectId}`)
  return object
}

const capabilityQueryFailureMessage =(status: number, text: string): string => {
  try {
    const parsed = JSON.parse(text) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return `Capability query failed: ${status}`
    const error = (parsed as { readonly error?: unknown }).error
    if (typeof error !== 'object' || error === null || Array.isArray(error)) return `Capability query failed: ${status}`
    const message = (error as { readonly message?: unknown }).message
    return typeof message === 'string' && message.length > 0 ? message : `Capability query failed: ${status}`
  } catch {
    return `Capability query failed: ${status}`
  }
}

const diagnosticPluginId = (capabilityId: string): string => capabilityId.split('.')[1] ?? 'world'

export const querySceneCapability = async <T = unknown>(
  sceneId: SceneId,
  capabilityId: string,
  input: unknown,
  options: SceneRequestOptions = {},
): Promise<T> => {
  const body = JSON.stringify({ input })
  const startedAtMs = performance.now()
  let responseStatus: number | undefined
  let recorded = false
  try {
    const response = await fetch(withActiveRoleSet(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/capabilities/${encodeURIComponent(capabilityId)}/invoke`)), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })
    responseStatus = response.status
    const text = await response.text()
    recordCapabilityQueryDiagnostics({
      ownerId: diagnosticPluginId(capabilityId),
      capabilityId,
      startedAtMs,
      durationMs: performance.now() - startedAtMs,
      requestBytes: body.length,
      responseBytes: text.length,
      status: response.status,
      ok: response.ok,
    })
    recorded = true
    if (!response.ok) throw new Error(capabilityQueryFailureMessage(response.status, text))
    const invocation = JSON.parse(text) as CapabilityInvocationResponse
    if (invocation.kind !== 'query') throw new Error(`Simulation Capability is not a query: ${capabilityId}`)
    return invocation.result as T
  } catch (err) {
    if (!recorded) {
      recordCapabilityQueryDiagnostics({
        ownerId: diagnosticPluginId(capabilityId),
        capabilityId,
        startedAtMs,
        durationMs: performance.now() - startedAtMs,
        requestBytes: body.length,
        responseBytes: 0,
        ...(responseStatus === undefined ? {} : { status: responseStatus }),
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
    throw err
  }
}

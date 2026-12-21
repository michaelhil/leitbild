// The requests of World's scene store (core/scenes/scene-store.ts). A scene is read by anyone with its id and sent whole by
// whoever holds its edit token; a session is a scene of the reserved Workspace made from one version of its record.
//   POST /api/scenes                      {} or {"from": "<scene>"}: 201 {scene, editToken, view}
//   GET  /api/scenes/<S>                  the record as stored, without the token
//   PUT  /api/scenes/<S>                  the whole record, told.version the version it was read at, header Edit-Token
//   POST /api/scenes/<S>/sessions         {} or {"paused": true}: 201 {scene, session, from, door}
//   GET  /api/scenes/<S>/sessions/<R>     {scene, session, from, door}, from the session's record; it loads nothing
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { z } from 'zod'
import { sceneIdSchema } from '../model/index.ts'
import { sceneFileText } from '../scenes/form.ts'
import { isSceneStoreRefusal, type SceneStore } from '../scenes/scene-store.ts'
import { readStoredScene, scenePaths, type StoredScene } from '../scenes/stored.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../workspaces/runtime-registry.ts'
import { worldWorkspacePaths } from '../workspaces/paths.ts'
import { apiError, json, readJson } from './responses.ts'

const scenesPath = /^\/api\/scenes(?:\/([^/]+)(\/sessions(?:\/([^/]+))?)?)?$/
const createInputSchema = z.strictObject({ from: z.string().min(1).optional() })
const sessionInputSchema = z.strictObject({ paused: z.literal(true).optional() })

/** How a session is played and read: World's Capabilities on it, in the reserved Workspace. */
const doorOf = (session: string) => ({
  invoke: `POST /api/workspaces/${RESERVED_WORKSPACE.id}/capabilities/<capability>/invoke`,
  resource: { workspaceId: RESERVED_WORKSPACE.id, moduleId: 'world', type: 'world.scene', id: session },
})
const sessionAnswer = (scene: string, session: string, record: StoredScene) =>
  ({ scene, session, from: record.arranged.from, door: doorOf(session) })

export const createSceneStoreApi = (config: {
  readonly store: SceneStore
  readonly workspaces: WorldWorkspaceRuntimeRegistry
  readonly dataDir: string
}) => {
  const sessionsRoot = worldWorkspacePaths(config.dataDir, RESERVED_WORKSPACE.id).scenes
  const notSent = (scene: string) => `Nothing has been sent to scene ${scene} yet`

  const body = async <T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> => {
    let raw: unknown
    try { raw = await readJson(request) } catch { return apiError(400, 'invalid_request', 'The body is not JSON') }
    const parsed = schema.safeParse(raw)
    return parsed.success ? parsed.data : apiError(400, 'invalid_request', parsed.error.issues.map(issue => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; '))
  }

  const answer = async (request: Request, scene: string | undefined, session: string | undefined, sessions: boolean): Promise<Response> => {
    const { method } = request
    if (scene === undefined) {
      if (method !== 'POST') return apiError(405, 'method_not_allowed', 'A new scene is asked for with POST')
      const input = await body(request, createInputSchema)
      if (input instanceof Response) return input
      const made = await config.store.create(input.from)
      return json({ ...made, view: `/?scene=${made.scene}` }, { status: 201 })
    }
    if (!sessions) {
      if (method === 'GET') {
        const record = await config.store.read(scene)
        if (record === null) return apiError(404, 'not_sent', notSent(scene))
        return new Response(sceneFileText(record), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
      }
      if (method !== 'PUT') return apiError(405, 'method_not_allowed', 'A scene is read with GET and sent with PUT')
      const record = await body(request, z.unknown())
      if (record instanceof Response) return record
      return json({ scene, ...await config.store.send(scene, request.headers.get('edit-token'), record) })
    }
    if (session === undefined) {
      if (method !== 'POST') return apiError(405, 'method_not_allowed', 'A session is started with POST')
      const input = await body(request, sessionInputSchema)
      if (input instanceof Response) return input
      const record = await config.store.read(scene)
      if (record === null) return apiError(409, 'not_sent', `${notSent(scene)}: send the scene's file first`)
      const from = { scene, version: record.told.version }
      const made: StoredScene = { arranged: { ...record.arranged, from }, told: { ...record.told, version: 0 } }
      const runtime = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace =>
        await workspace.scenes.create({ record: made, ...(input.paused === true ? { paused: true } : { autoPlay: true }) }))
      return json(sessionAnswer(scene, runtime.id, made), { status: 201 })
    }
    if (method !== 'GET') return apiError(405, 'method_not_allowed', 'A session is read with GET')
    const id = sceneIdSchema.safeParse(session)
    const record = id.success ? await readStoredScene(scenePaths(sessionsRoot, id.data).scene) : null
    if (record === null || record.arranged.from?.scene !== scene) return apiError(404, 'session_not_found', `Scene ${scene} has no session ${session}`)
    return json(sessionAnswer(scene, session, record))
  }

  return async (request: Request, url: URL): Promise<Response | null> => {
    const match = url.pathname.match(scenesPath)
    if (!match) return null
    const [, scene, sessions, session] = match
    try {
      return await answer(request, scene === undefined ? undefined : decodeURIComponent(scene), session === undefined ? undefined : decodeURIComponent(session), sessions !== undefined)
    } catch (error) {
      if (isSceneStoreRefusal(error)) return apiError(error.status, error.code, error.message, error.details)
      if (error instanceof Error && 'code' in error && error.code === 'storage_budget_exceeded') return apiError(507, 'storage_budget_exceeded', error.message)
      throw error
    }
  }
}

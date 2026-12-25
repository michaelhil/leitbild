// The requests of World's scene store (core/scenes/scene-store.ts), as the contract both sites answer says (Leitbild wiki,
// world/scenes-and-sessions.md). A scene is read by anyone with its id and sent whole by whoever holds its edit token; a
// session is a scene of the reserved Workspace made from one version of its record.
//   POST /api/scenes                       {} or {"from": "<scene>"}: 201 {scene, editToken, view, edit}
//   GET  /api/scenes?author=<text>         the scenes of that author, the most recently sent first
//   GET  /api/scenes/<S>                   the record as stored, without the token, to any origin
//   PUT  /api/scenes/<S>                   header Edit-Token: the whole record at the version it was read at, or {"session": R}
//   POST /api/scenes/<S>/sessions          {version?, paused?, session?}: 201 made, 200 joined {scene, session, from, door, view}
//   GET  /api/scenes/<S>/sessions/<R>      {scene, session, from, door, view}, from the session's record; it loads nothing
//   GET  /api/scenes/<S>/versions          {scene, versions: [{version, at}]}
//   GET  /api/scenes/<S>/versions/<n>      the record as it was stored at version n
//   GET  .../text?view=full|briefing       the scene, a version or a session as people read it (sceneText), to any origin
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { sceneText, type SceneWords } from '@shared/components'
import { z } from 'zod'
import { SESSION_ID_PATTERN } from '../external-screens.ts'
import { sceneIdSchema, type SceneId } from '../model/index.ts'
import { sceneFileText } from '../scenes/form.ts'
import { isSceneStoreRefusal, type SceneStore } from '../scenes/scene-store.ts'
import { sceneWords } from '../scenes/scene-words.ts'
import { createKeyedOperations } from '../storage/keyed-operations.ts'
import type { StoredScene } from '../scenes/stored.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../workspaces/runtime-registry.ts'
import { apiError, json, readJson } from './responses.ts'

const scenesPath = /^\/api\/scenes(?:\/([^/]+)(?:\/(sessions|versions)(?:\/([^/]+))?)?)?$/
const createInputSchema = z.strictObject({ from: z.string().min(1).optional() })
/** A session's id in World's own form, as a caller that works one out writes it: `scene-` and a lower-case v4 uuid. */
const sessionIdSchema = z.string().regex(SESSION_ID_PATTERN, 'a session here is scene- and a lower-case v4 uuid')
const sessionInputSchema = z.strictObject({
  version: z.number().int().nonnegative().optional(),
  paused: z.boolean().optional(),
  session: sessionIdSchema.optional(),
})
const versionNumber = /^(?:0|[1-9]\d*)$/
/** A scene, a version or a session read as text: the path of what is read, and /text. */
const textPath = /^(\/api\/scenes\/[^/]+(?:\/(?:sessions|versions)\/[^/]+)?)\/text$/
const TEXT_VIEWS = ['full', 'briefing'] as const

/** How a session is played and read: World's Capabilities on it, in the reserved Workspace. */
const doorOf = (session: string) => ({
  invoke: `POST /api/workspaces/${RESERVED_WORKSPACE.id}/capabilities/<capability>/invoke`,
  resource: { workspaceId: RESERVED_WORKSPACE.id, moduleId: 'world', type: 'world.scene', id: session },
})
const viewOf = (scene: string) => `/?scene=${encodeURIComponent(scene)}`
const sessionAnswer = (scene: string, session: string, record: StoredScene) =>
  ({ scene, session, from: record.arranged.from, door: doorOf(session), view: `${viewOf(scene)}&session=${encodeURIComponent(session)}` })
/** A record as World writes its file (sceneFileText), so what a reader keeps is the file itself. */
const recordAnswer = (record: StoredScene): Response =>
  new Response(sceneFileText(record), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export const createSceneStoreApi = (config: {
  readonly store: SceneStore
  readonly workspaces: WorldWorkspaceRuntimeRegistry
}) => {
  const notSent = (scene: string) => `Nothing has been sent to scene ${scene} yet`
  // A named session is made or joined once at a time, so the screens of one room that ask together get one session.
  const named = createKeyedOperations<string>()
  // The words of the text are those of World's form and Capabilities, which do not change while the server runs.
  let words: Promise<SceneWords> | undefined
  const wordsOf = () => words ??= config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace =>
    sceneWords(workspace.scenes.form, workspace.scenes.installedCapabilities))

  const body = async <T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> => {
    let raw: unknown
    try { raw = await readJson(request) } catch { return apiError(400, 'invalid_request', 'The body is not JSON') }
    const parsed = schema.safeParse(raw)
    return parsed.success ? parsed.data : apiError(400, 'invalid_request', parsed.error.issues.map(issue => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; '))
  }

  const scenes = async (request: Request, url: URL): Promise<Response> => {
    if (request.method === 'GET') {
      const author = url.searchParams.get('author')
      if (author === null) return apiError(400, 'invalid_request', 'Scenes are listed by their author: GET /api/scenes?author=<the name in told.notes.author>')
      const { scenes, unreadable } = await config.store.byAuthor(author)
      return json({ scenes: scenes.map(scene => ({ ...scene, view: viewOf(scene.scene) })), ...(unreadable.length > 0 && { unreadable: unreadable.map(scene => ({ scene, view: viewOf(scene) })) }) })
    }
    if (request.method !== 'POST') return apiError(405, 'method_not_allowed', 'A new scene is asked for with POST, the scenes of an author read with GET')
    const input = await body(request, createInputSchema)
    if (input instanceof Response) return input
    const made = await config.store.create(input.from)
    return json({ ...made, view: viewOf(made.scene), edit: `${viewOf(made.scene)}#edit=${made.editToken}` }, { status: 201 })
  }

  const one = async (request: Request, id: string): Promise<Response> => {
    if (request.method === 'GET') {
      const record = await config.store.read(id)
      return record === null ? apiError(404, 'not_sent', notSent(id)) : recordAnswer(record)
    }
    if (request.method !== 'PUT') return apiError(405, 'method_not_allowed', 'A scene is read with GET and sent with PUT')
    const record = await body(request, z.unknown())
    if (record instanceof Response) return record
    return json({ scene: id, ...await config.store.send(id, request.headers.get('edit-token'), record) })
  }

  /** A session of `scene` made under `id`, or under a new id; it plays unless it is to wait at its beginning. */
  const made = async (scene: string, record: StoredScene, paused: boolean, id?: SceneId): Promise<Response> => {
    const session: StoredScene = { arranged: { ...record.arranged, from: { scene, version: record.told.version } }, told: { ...record.told, version: 0 } }
    const runtime = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace =>
      await workspace.scenes.create({ record: session, ...(id === undefined ? {} : { id }), ...(paused ? { paused: true } : { autoPlay: true }) }))
    return json(sessionAnswer(scene, runtime.id, session), { status: 201 })
  }

  const start = async (request: Request, scene: string): Promise<Response> => {
    if (request.method !== 'POST') return apiError(405, 'method_not_allowed', 'A session is started with POST')
    const input = await body(request, sessionInputSchema)
    if (input instanceof Response) return input
    const record = async (): Promise<StoredScene | Response> => {
      const newest = await config.store.read(scene)
      if (newest === null) return apiError(409, 'not_sent', `${notSent(scene)}: send the scene's file first`)
      return input.version === undefined ? newest : await config.store.version(scene, input.version)
    }
    if (input.session === undefined) {
      const from = await record()
      return from instanceof Response ? from : await made(scene, from, input.paused === true)
    }
    const id = sceneIdSchema.parse(input.session)
    return await named.run(id, async () => {
      const there = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace => await workspace.scenes.storedScene(id))
      if (there !== null) {
        if (there.arranged.from?.scene !== scene) return apiError(409, 'session_of_another_scene', `Session ${id} is a session of another scene, not of ${scene}`)
        // A named session that no longer loads is made again under its name: whoever names it (a screen) has no other.
        const loads = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace =>
          await workspace.scenes.load(id).then(runtime => runtime.failure() === null, () => false))
        if (loads) return json(sessionAnswer(scene, id, there))
        await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, async workspace => await workspace.scenes.delete(id))
      }
      const from = await record()
      return from instanceof Response ? from : await made(scene, from, input.paused === true, id)
    })
  }

  const session = async (request: Request, scene: string, id: string): Promise<Response> => {
    if (request.method !== 'GET') return apiError(405, 'method_not_allowed', 'A session is read with GET')
    return json(sessionAnswer(scene, id, await config.store.session(scene, id)))
  }

  const versions = async (request: Request, scene: string, n: string | undefined): Promise<Response> => {
    if (request.method !== 'GET') return apiError(405, 'method_not_allowed', 'The versions of a scene are read with GET')
    if (n === undefined) return json({ scene, versions: await config.store.versions(scene) })
    if (!versionNumber.test(n)) return apiError(404, 'version_not_found', `Scene ${scene} has no version ${n}`)
    return recordAnswer(await config.store.version(scene, Number(n)))
  }

  const answer = async (request: Request, url: URL, [, id, kind, inner]: RegExpMatchArray): Promise<Response> => {
    const decoded = (part: string | undefined) => part === undefined ? undefined : decodeURIComponent(part)
    const scene = decoded(id), within = decoded(inner)
    if (scene === undefined) return await scenes(request, url)
    if (kind === undefined) {
      let response: Response
      try { response = await one(request, scene) } catch (error) { response = refused(error) }
      // Any page may ask whether this site holds a scene: the other site's, to send a visitor there.
      if (request.method === 'GET') response.headers.set('Access-Control-Allow-Origin', '*')
      return response
    }
    if (kind === 'versions') return await versions(request, scene, within)
    return within === undefined ? await start(request, scene) : await session(request, scene, within)
  }
  /** A record as people read it, read as GET reads the scene, the version or the session; any page may ask for it. */
  const asText = async (request: Request, url: URL, [, id, kind, inner]: RegExpMatchArray): Promise<Response> => {
    if (request.method !== 'GET') return apiError(405, 'method_not_allowed', 'A scene is read as text with GET')
    const view = url.searchParams.get('view') ?? 'full'
    if (!(TEXT_VIEWS as readonly string[]).includes(view)) return apiError(400, 'invalid_request', `A scene is read as text with view=${TEXT_VIEWS.join(' or view=')}`)
    const scene = decodeURIComponent(id!), within = inner === undefined ? undefined : decodeURIComponent(inner)
    let record: StoredScene | null
    if (kind === undefined) record = await config.store.read(scene)
    else if (kind === 'sessions') record = await config.store.session(scene, within!)
    else if (!versionNumber.test(within!)) return apiError(404, 'version_not_found', `Scene ${scene} has no version ${within}`)
    else record = await config.store.version(scene, Number(within))
    if (record === null) return apiError(404, 'not_sent', notSent(scene))
    return new Response(sceneText(record, await wordsOf(), view as typeof TEXT_VIEWS[number]), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' } })
  }
  const refused = (error: unknown): Response => {
    if (isSceneStoreRefusal(error)) return apiError(error.status, error.code, error.message, error.details)
    if (error instanceof Error && 'code' in error && error.code === 'storage_budget_exceeded') return apiError(507, 'storage_budget_exceeded', error.message)
    throw error
  }

  return async (request: Request, url: URL): Promise<Response | null> => {
    const text = url.pathname.match(textPath)?.[1]?.match(scenesPath)
    if (text) {
      let response: Response
      try { response = await asText(request, url, text) } catch (error) { response = refused(error) }
      response.headers.set('Access-Control-Allow-Origin', '*')
      return response
    }
    const match = url.pathname.match(scenesPath)
    if (!match) return null
    try { return await answer(request, url, match) } catch (error) { return refused(error) }
  }
}

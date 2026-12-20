import { sharedScreensStatus } from '../scenes/shared-screens.ts'
import { playersOf } from '../scenes/components.ts'
import { givenSceneOf, sceneDigest } from '../scenes/stored.ts'
import { sourceDocumentPathSchema,sourceRevisionSchema,type AccessContext } from '@leitbild/contracts'
import { z } from 'zod'
import { actorIdSchema,clientIdSchema,interactionEndpointSchema,interactionSignalSchema,isSideView,nowIso,objectIdSchema,procedureIdSchema,procedureSourceIdSchema,sceneRolesOf,sceneIdSchema,type CompiledScene,type InteractionSignal,type RoleSees,type SceneId } from '../model/index.ts'
import type { Actor } from '../scenes/actors.ts'
import { actorForPerspective, assertControllerRole, assertHoldsRole, isRoleGateRefusal, parseRoleSetParameter, resolveScenePerspective, roleSetParameter, roleViewNotSupportedRefusal, seesOfPerspective, type ScenePerspective } from '../scenes/role-gates.ts'
import { sideViewOfCompiledScene, sideViewOfSnapshot } from '../scenes/side-view.ts'
import { pageObjectsOf } from '../plugins/page-objects.ts'
import { CommandIdempotencyConflictError } from '../scenes/command-idempotency.ts'
import type { SceneRegistry } from '../scenes/registry.ts'
import type { SceneRuntime } from '../scenes/runtime.ts'
import { apiError,json,readJson,revalidatedJson,zodReason } from './responses.ts'
import { sceneCopyInputSchema } from '../scenes/execution.ts'
import { recordingSeriesQuerySchema } from '../model/recording.ts'
import { displaySceneOf, handleDashboard, handleDisplayRoute, handleLayoutDisplay } from './display-capabilities.ts'
import { displayRuntimeIdentity } from './display-provenance.ts'
import { guideInputs, presentationInputs, runGuideOperation, runPresentationOperation } from '../guides/operations.ts'
import { guideReadingSchema, presentationOutputs } from '../guides/wire.ts'
import { isGuidanceFailure } from '../guides/errors.ts'

const defaultOperatorActorId = actorIdSchema.parse('actor:operator')

export interface SceneRouteConfig {
  readonly registry: SceneRegistry
  readonly accessContext: AccessContext
  /** Connections holding each role of a scene, for its public presence. */
  readonly roleHolders: (sceneId: SceneId) => Readonly<Record<string, number>>
}

/**
 * scene routes a screen may use in a role scene before it holds a role: presence
 * (the role picker reads it), copy, delete and the arrangement (authoring
 * outside play). Every other scene route carries the screen's role set
 * in the `roles` query parameter.
 */
const isOpenSceneRoute = (method: string, suffix: string): boolean =>
  (method === 'GET' && suffix === '/presence')
  || (method === 'GET' && suffix === '/arrangement')
  || (method === 'POST' && suffix === '/copies')
  || (method === 'DELETE' && suffix === '')

/**
 * The scene routes that build a side view's picture: the scene read, its
 * snapshot, presence and scene-scoped Capability invocation (where the scene
 * admits only role-aware plugin Capabilities). A side view reaches no other.
 */
const isSideViewSceneRoute = (method: string, suffix: string): boolean =>
  (method === 'GET' && (suffix === '' || suffix === '/snapshot' || suffix === '/presence'))
  || (method === 'POST' && /^\/capabilities\/[^/]+\/invoke$/.test(suffix))
  || (method === 'POST' && /^\/(guide|presentation)\/[a-z]+$/.test(suffix))

interface RouteView {
  readonly perspective: ScenePerspective
  /** What the caller sees; everything in open mode and on open routes without a role set. */
  readonly sees: RoleSees
}

const openView: RouteView = { perspective: { kind: 'open' }, sees: 'all' }

const sceneRouteView = async (req: Request, url: URL, pathname: string, registry: SceneRegistry): Promise<RouteView> => {
  const match = pathname.match(/^\/scenes\/([^/]+)(\/.*)?$/)
  if (!match) return openView
  const suffix = match[2] ?? ''
  const open = isOpenSceneRoute(req.method, suffix)
  const requested = parseRoleSetParameter(url.searchParams.get(roleSetParameter))
  if (open && requested === null) return openView
  const sceneId = sceneIdSchema.parse(decodeURIComponent(match[1] ?? ''))
  const declaration = await registry.sceneRoles(sceneId)
  // Open routes need no role. Only in a sided scene does one asked with a role
  // set answer as that view, so a side view never reaches copy or delete.
  if (open && declaration?.sides === undefined) return openView
  const perspective = resolveScenePerspective(declaration, requested)
  if (!open) assertHoldsRole(perspective)
  const sees = seesOfPerspective(declaration, perspective)
  if (isSideView(sees) && !isSideViewSceneRoute(req.method, suffix)) throw roleViewNotSupportedRefusal('This scene route')
  return { perspective, sees }
}

/** The scene fetch serves authoring material; asked as a side view of the scene's roles, it is refused. */
const assertSceneFetchView = (url: URL, compiled: CompiledScene): void => {
  const requested = parseRoleSetParameter(url.searchParams.get(roleSetParameter))
  if (requested === null) return
  const declaration = sceneRolesOf(compiled)
  const perspective = resolveScenePerspective(declaration, requested)
  if (isSideView(seesOfPerspective(declaration, perspective))) throw roleViewNotSupportedRefusal('The scene fetch')
}

export const capabilityInvocationRequestSchema = z.object({
  input: z.custom<unknown>(value => value !== undefined, 'input is required'),
  idempotencyKey: z.string().min(1).max(256).optional(),
  expectedRevision: z.number().int().nonnegative().optional(),
}).strict()

const signalRequestSchema = z.object({
  actorId: actorIdSchema.optional(),
  clientId: clientIdSchema.optional(),
  source: interactionEndpointSchema.optional(),
  type: z.string().min(1),
  targetObjectIds: z.array(objectIdSchema).optional(),
  targets: z.array(interactionEndpointSchema).optional(),
  payload: z.unknown(),
  severity: z.enum(['info', 'notice', 'warning', 'critical']).optional(),
  correlationId: z.string().min(1).optional(),
  causationId: z.string().min(1).optional(),
  ttlMs: z.number().finite().positive().optional(),
})

export const buildSceneActor = (actorId: Actor['id'], role: Actor['role'] = 'operator'): Actor => ({
  id: actorId,
  label: actorId,
  role,
})

export const actorIdForAccessContext = (accessContext: AccessContext): Actor['id'] =>
  accessContext.actor.id === undefined
    ? defaultOperatorActorId
    : actorIdSchema.parse(`actor:${accessContext.actor.kind}:${accessContext.actor.id}`)

export const buildSceneActorForAccess = (accessContext: AccessContext): Actor => {
  const actor = buildSceneActor(
    actorIdForAccessContext(accessContext),
    accessContext.actor.kind === 'ai'
      ? 'ai_agent'
      : accessContext.actor.kind === 'system'
        ? 'system'
        : 'operator',
  )
  // Attribution only: a name shown beside what this actor did, never an identity check.
  const displayName = accessContext.actor.displayName?.trim().slice(0, 80)
  return displayName === undefined || displayName.length === 0 ? actor : { ...actor, displayName }
}

const buildSignal = (sceneId: SceneId, raw: unknown, defaultActorId: Actor['id']): {
  readonly signal: InteractionSignal
  readonly actor: Actor
} => {
  const parsed = signalRequestSchema.parse(raw)
  const actorId = parsed.actorId ?? defaultActorId
  const targets = parsed.targets ?? parsed.targetObjectIds?.map(objectId => ({ kind: 'object' as const, id: objectId })) ?? []
  const signal = interactionSignalSchema.parse({
    id: `signal:${crypto.randomUUID()}`,
    sceneId,
    at: nowIso(),
    source: parsed.source ?? (parsed.clientId
      ? { kind: 'client', id: parsed.clientId }
      : { kind: 'actor', id: actorId }),
    targets,
    type: parsed.type,
    payload: parsed.payload,
    ...(parsed.severity === undefined ? {} : { severity: parsed.severity }),
    ...(parsed.correlationId === undefined ? {} : { correlationId: parsed.correlationId }),
    ...(parsed.causationId === undefined ? {} : { causationId: parsed.causationId }),
    ...(parsed.ttlMs === undefined ? {} : { ttlMs: parsed.ttlMs }),
  }) as InteractionSignal
  return { signal, actor: buildSceneActor(actorId) }
}

/**
 * `?scene=declarations` asks for the scene read with the Compiled scene's
 * declarations only: its initial objects are left out (an empty list). A scene
 * page works from the snapshot's objects and never reads them; they repeat
 * every object's plugin data and are half of a plant's read.
 */
export const sceneReadParameter = 'scene'
export const sceneDeclarationsOnly = 'declarations'

const sceneReadSchema = z.literal(sceneDeclarationsOnly).nullable()
const declarationsOnly = (url: URL): boolean => sceneReadSchema.parse(url.searchParams.get(sceneReadParameter)) !== null

/**
 * The scene read. A side view's is built key by key from the allow-list: its
 * objects by audience, the sequence and clock, redacted scene state, and
 * the Compiled scene without initial objects or timeline.
 * The snapshot's objects are in their page form (pageObjectsOf): a physical
 * layout without its scene source, which its scene reads when it loads.
 */
const sceneResponse = async (
  registry: SceneRegistry,
  runtime: SceneRuntime,
  sees: RoleSees,
  declarations: boolean,
): Promise<{
  readonly id: typeof runtime.id
  readonly snapshot: ReturnType<SceneRuntime['snapshot']>
  readonly scene?: CompiledScene
}> => {
  const snapshot = runtime.snapshot()
  // Join/get/reset already holds the loaded runtime: reuse the Compiled scene its now began from rather than
  // rereading it for each response.
  const compiled = registry.loadedCompiledScene(runtime.id)
  const view = isSideView(sees) ? sideViewOfSnapshot(snapshot, sees) : snapshot
  return {
    id: runtime.id,
    snapshot: { ...view, objects: pageObjectsOf(runtime.plugins(), view.objects) },
    scene: isSideView(sees) ? sideViewOfCompiledScene(compiled, sees) : declarations ? { ...compiled, initialObjects: [] } : compiled,
  }
}

const handleSceneApiInner = async (
  req: Request,
  url: URL,
  config: SceneRouteConfig,
): Promise<Response | null> => {
  if (config.accessContext.workspaceId !== config.registry.workspaceId) {
    throw new Error(`Workspace context mismatch: expected ${config.registry.workspaceId}, got ${config.accessContext.workspaceId}`)
  }
  const apiPrefix = `/api/workspaces/${encodeURIComponent(config.registry.workspaceId)}/world`
  if (!url.pathname.startsWith(`${apiPrefix}/`)) return null
  const pathname = url.pathname.slice(apiPrefix.length)
  const { perspective, sees } = await sceneRouteView(req, url, pathname, config.registry)

  const guidanceMatch = pathname.match(/^\/scenes\/([^/]+)\/(guide|presentation)\/([a-z]+)$/)
  if (guidanceMatch && req.method === 'POST') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(guidanceMatch[1]!))
    const family = guidanceMatch[2]!, operation = guidanceMatch[3]!
    const call = { registry: config.registry, sceneId, actor: actorForPerspective(buildSceneActorForAccess(config.accessContext), perspective) }
    try {
      const input = await readJson(req)
      if (family === 'guide' && Object.hasOwn(guideInputs, operation)) return json({ result: guideReadingSchema.parse(await runGuideOperation(operation as keyof typeof guideInputs, input, call)) })
      if (family === 'presentation' && Object.hasOwn(presentationInputs, operation)) {
        const kind = operation as keyof typeof presentationInputs
        return json({ result: presentationOutputs[kind].parse(await runPresentationOperation(kind, input, call)) })
      }
      return apiError(404, 'guidance_operation_not_found', 'This guidance operation is not supported')
    } catch (error) {
      if (isGuidanceFailure(error)) return apiError(error.status, error.code, error.message)
      if (error instanceof z.ZodError) return apiError(400, 'invalid_guidance_input', zodReason(error))
      if (isRoleGateRefusal(error)) return apiError(error.status, error.code, error.message, error.details)
      throw error
    }
  }

  const preparedMatch = pathname.match(/^\/prepared-scenes\/([^/]+)$/)
  if (preparedMatch && req.method === 'GET') {
    const preparedId = decodeURIComponent(preparedMatch[1] ?? '')
    // A prepared scene as it compiles.
    const compiled = await config.registry.compilePrepared(preparedId)
    if (!compiled) return apiError(404, 'prepared_scene_not_found', 'scene not found')
    assertSceneFetchView(url, compiled)
    return json({ scene: compiled })
  }

  // Presence extends no lease and loads no scene but one with no beginning (one
  // cut short), which has no clock and no roles to tell until it begins. Embedded views
  // poll it to decide whether a scene is live without keeping an unattended scene alive.
  const presenceMatch = pathname.match(/^\/scenes\/([^/]+)\/presence$/)
  if (presenceMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(presenceMatch[1] ?? ''))
    const summary = await config.registry.summary(sceneId)
    if (summary.preparedId === null) {
      return apiError(404, 'scene_not_found', summary.loadError ?? 'scene not found')
    }
    const execution = await config.registry.executionOverview(sceneId)
    const roles = await config.registry.sceneRoles(sceneId)
    const loaded = config.registry.get(sceneId)
    const displayIdentity = loaded === undefined ? null : displayRuntimeIdentity(loaded)
    return json({
      sceneId,
      title: summary.title,
      loaded: loaded !== undefined,
      ...(displayIdentity === null ? {} : { displayEpoch: displayIdentity.epoch, snapshotSeq: displayIdentity.sequence }),
      execution,
      ...(roles === null ? {} : {
        roles: {
          roles: roles.roles,
          presets: roles.presets,
          ...(roles.sides === undefined ? {} : { sides: roles.sides }),
          holders: config.roleHolders(sceneId),
        },
      }),
    })
  }

  // The scene as stored, in the form, with the digest an arrange names, and who plays its things (playersOf): for a page
  // that changes it, which has no library. Read from the stored scene; never loads it.
  const arrangementMatch = pathname.match(/^\/scenes\/([^/]+)\/arrangement$/)
  if (arrangementMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(arrangementMatch[1] ?? ''))
    const stored = await config.registry.storedScene(sceneId)
    if (stored === null) return apiError(404, 'scene_not_found', 'scene not found')
    return json({ scene: givenSceneOf(stored), digest: sceneDigest(stored), players: playersOf(stored.arranged, config.registry.form) })
  }

  const sceneMatch = pathname.match(/^\/scenes\/([^/]+)$/)
  if (sceneMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(sceneMatch[1] ?? ''))
    let runtime: SceneRuntime
    try {
      runtime = await config.registry.load(sceneId)
    } catch (err) {
      if ((err as Error).message.startsWith('Scene not found:')) {
        return apiError(404, 'scene_not_found', 'scene not found')
      }
      throw err
    }
    return json(await sceneResponse(config.registry, runtime, sees, declarationsOnly(url)))
  }

  if (sceneMatch && req.method === 'DELETE') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(sceneMatch[1] ?? ''))
    const deleted = await config.registry.delete(sceneId)
    if (!deleted) return apiError(404, 'scene_not_found', 'scene not found')
    return json({ id: sceneId, deleted: true })
  }

  const snapshotMatch = pathname.match(/^\/scenes\/([^/]+)\/snapshot$/)
  if (snapshotMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(snapshotMatch[1] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    return json(await sceneResponse(config.registry, runtime, sees, declarationsOnly(url)))
  }

  const capabilitiesMatch = pathname.match(/^\/scenes\/([^/]+)\/capabilities$/)
  if (capabilitiesMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(capabilitiesMatch[1] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    return json(runtime.capabilities())
  }

  const resetMatch = pathname.match(/^\/scenes\/([^/]+)\/reset$/)
  if (resetMatch && req.method === 'POST') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(resetMatch[1] ?? ''))
    assertControllerRole(perspective, 'Resetting the scene')
    await config.registry.reset(sceneId)
    // Then it is read as any first read of it is: arranged while it was under way, it may have roles only now, and held
    // open by this request it is not arranged again between the asking and the answer.
    const release = config.registry.acquireLease(sceneId, 'api')
    try {
      const now = await sceneRouteView(req, url, pathname, config.registry)
      return json(await sceneResponse(config.registry, await config.registry.load(sceneId), now.sees, declarationsOnly(url)))
    } finally { release() }
  }

  const copiesMatch = pathname.match(/^\/scenes\/([^/]+)\/copies$/)
  if (copiesMatch && req.method === 'POST') {
    const sourceId = sceneIdSchema.parse(decodeURIComponent(copiesMatch[1] ?? ''))
    const input = sceneCopyInputSchema.parse(await readJson(req))
    const result = await config.registry.copy(sourceId, input.name === undefined ? {} : { name: input.name })
    return json({
      id: result.id,
      uiPath: `/workspaces/${encodeURIComponent(config.registry.workspaceId)}/world/scenes/${encodeURIComponent(result.id)}`,
    }, { status: 201 })
  }

  const objectsMatch = pathname.match(/^\/scenes\/([^/]+)\/objects$/)
  if (objectsMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(objectsMatch[1] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    return json({ objects: runtime.snapshot().objects })
  }

  const objectMatch = pathname.match(/^\/scenes\/([^/]+)\/objects\/([^/]+)$/)
  if (objectMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(objectMatch[1] ?? ''))
    const objectId = objectIdSchema.parse(decodeURIComponent(objectMatch[2] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const object = runtime.snapshot().objects.find(candidate => candidate.id === objectId)
    if (!object) return apiError(404, 'object_not_found', 'object not found')
    return json({ object })
  }

  const eventsMatch = pathname.match(/^\/scenes\/([^/]+)\/events$/)
  if (eventsMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(eventsMatch[1] ?? ''))
    const afterSeqParam = url.searchParams.get('afterSeq')
    const afterSeq = afterSeqParam === null ? undefined : z.coerce.number().int().nonnegative().parse(afterSeqParam)
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const events = runtime.events(afterSeq === undefined ? {} : { afterSeq })
    return json({ events, nextSeq: events.at(-1)?.seq ?? afterSeq ?? 0 })
  }

  const historySamplesMatch = pathname.match(/^\/scenes\/([^/]+)\/history\/samples$/)
  if (historySamplesMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(historySamplesMatch[1] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const optional = (name: string): string | undefined => url.searchParams.get(name) ?? undefined
    const limitParam = optional('limit')
    const historyTimestamp = z.string().datetime({ offset: true }).transform(value => new Date(value).toISOString())
    const query = {
      ...(optional('runtimeId') === undefined ? {} : { runtimeId: z.string().min(1).max(128).parse(optional('runtimeId')) }),
      ...(optional('seriesId') === undefined ? {} : { seriesId: z.string().min(1).max(128).parse(optional('seriesId')) }),
      ...(optional('subjectId') === undefined ? {} : { subjectId: z.string().min(1).max(128).parse(optional('subjectId')) }),
      ...(optional('signalId') === undefined ? {} : { signalId: z.string().min(1).max(512).parse(optional('signalId')) }),
      ...(optional('from') === undefined ? {} : { from: historyTimestamp.parse(optional('from')) }),
      ...(optional('to') === undefined ? {} : { to: historyTimestamp.parse(optional('to')) }),
      ...(limitParam === undefined ? {} : { limit: z.coerce.number().int().positive().max(10_000).parse(limitParam) }),
    }
    return json(runtime.recordedSamples(recordingSeriesQuerySchema.parse({ ...query,
      mode: optional('mode'),
      ...(optional('timeAxis') === undefined ? {} : { timeAxis: z.enum(['observed', 'simulation']).parse(optional('timeAxis')) }),
      ...(optional('beforeSequence') === undefined ? {} : { beforeSequence: z.coerce.number().int().positive().parse(optional('beforeSequence')) }),
    })))
  }

  const historyMatch = pathname.match(/^\/scenes\/([^/]+)\/history$/)
  if (historyMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(historyMatch[1] ?? ''))
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const status = runtime.recordingStatus()
    return json({ status, series: status?.captureState === 'unavailable' ? null : runtime.recordingSeries() })
  }

  const invocationMatch = pathname.match(/^\/scenes\/([^/]+)\/capabilities\/([^/]+)\/invoke$/)
  if (invocationMatch && req.method === 'POST') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(invocationMatch[1] ?? ''))
    const capabilityId = decodeURIComponent(invocationMatch[2] ?? '')
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const invocation = capabilityInvocationRequestSchema.parse(await readJson(req))
    try {
      const actor = actorForPerspective(buildSceneActorForAccess(config.accessContext), perspective)
      const outcome = await runtime.invokeCapability(actor, {
        capabilityId,
        input: invocation.input,
        ...(invocation.expectedRevision === undefined ? {} : { expectedRevision: invocation.expectedRevision }),
        ...(invocation.idempotencyKey === undefined ? {} : { idempotencyKey: invocation.idempotencyKey }),
      })
      return json(outcome)
    } catch (error) {
      const reason = error instanceof z.ZodError ? zodReason(error) : error instanceof Error ? error.message : String(error)
      if (isRoleGateRefusal(error)) return apiError(error.status, error.code, reason, error.details)
      if (error instanceof CommandIdempotencyConflictError) {
        return apiError(error.status, error.code, reason)
      }
      return apiError(400, 'capability_invocation_failed', reason)
    }
  }

  // Vignettes for people (architecture A6): open, sample or default one, read or change a dashboard (A4), read as this
  // screen's perspective; never the AI's.
  const displayMatch = pathname.match(/^\/scenes\/([^/]+)\/displays\/(view|sample|default|layout|dashboard\/read|dashboard\/update)$/)
  if (displayMatch && req.method === 'POST') {
    if (config.accessContext.actor.kind === 'ai') return apiError(403, 'display_route_for_people', 'The display routes serve people; the Assistant composes through world.scene.display.compose and reads and changes a dashboard through world.scene.dashboard.read and .update')
    // A display never loads a scene: one not loaded is reported, and the display waits for someone to open it.
    const runtime = config.registry.get(sceneIdSchema.parse(decodeURIComponent(displayMatch[1] ?? '')))
    if (runtime === undefined) return apiError(409, 'scene_not_loaded', 'The scene is not loaded; a display shows it once someone opens it')
    const actor = actorForPerspective(buildSceneActorForAccess(config.accessContext), perspective)
    if (displayMatch[2] === 'layout') return await handleLayoutDisplay(config.registry, runtime, actor, await readJson(req))
    const scene = await displaySceneOf(config.registry, runtime, actor)
    const dashboard = displayMatch[2] === 'dashboard/read' ? 'read' : displayMatch[2] === 'dashboard/update' ? 'update' : null
    if (dashboard !== null) return await handleDashboard(dashboard, await readJson(req), { registry: config.registry, runtime, scene, by: 'person' })
    return (await handleDisplayRoute(displayMatch[2]!, await readJson(req), scene))!
  }

  const procedureCatalogMatch = pathname.match(/^\/scenes\/([^/]+)\/procedures$/)
  if (procedureCatalogMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(procedureCatalogMatch[1] ?? ''))
    const runtime = await config.registry.load(sceneId)
    const sourceIdParam = url.searchParams.get('sourceId')
    const refresh = url.searchParams.get('refresh') === 'true'
    const catalog = await runtime.procedureCatalog({
      ...(sourceIdParam === null ? {} : { sourceId: procedureSourceIdSchema.parse(sourceIdParam) }),
      refresh,
    })
    return json({ catalog })
  }

  const procedureDocumentMatch = pathname.match(/^\/scenes\/([^/]+)\/procedures\/([^/]+)$/)
  if (procedureDocumentMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(procedureDocumentMatch[1] ?? ''))
    const procedureId = procedureIdSchema.parse(decodeURIComponent(procedureDocumentMatch[2] ?? ''))
    const runtime = await config.registry.load(sceneId)
    const sourceIdParam = url.searchParams.get('sourceId')
    const sourceRevisionParam = url.searchParams.get('sourceRevision')
    const sourcePathParam = url.searchParams.get('sourcePath')
    if (sourcePathParam !== null && sourceRevisionParam === null) {
      return apiError(400, 'invalid_procedure_source_reference', 'sourcePath requires sourceRevision')
    }
    const procedure = await runtime.procedureDocument({
      procedureId,
      ...(sourceIdParam === null ? {} : { sourceId: procedureSourceIdSchema.parse(sourceIdParam) }),
      ...(sourceRevisionParam === null ? {} : { sourceRevision: sourceRevisionSchema.parse(sourceRevisionParam) }),
      ...(sourcePathParam === null ? {} : { sourcePath: sourceDocumentPathSchema.parse(sourcePathParam) }),
    })
    // A document at a revision is fixed, but what World compiles from it can change with a release: the tag names the
    // compiled document, apart from when this request fetched it, so every page of a browser reuses one copy until then.
    return revalidatedJson(req, { procedure }, { ...procedure, source: { ...procedure.source, fetchedAt: undefined } })
  }

  const procedureRunsMatch = pathname.match(/^\/scenes\/([^/]+)\/procedure-runs$/)
  if (procedureRunsMatch && req.method === 'GET') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(procedureRunsMatch[1] ?? ''))
    const runtime = await config.registry.load(sceneId)
    return json({ procedures: runtime.snapshot().procedures ?? { runs: [] } })
  }

  const signalMatch = pathname.match(/^\/scenes\/([^/]+)\/signals$/)
  if (signalMatch && req.method === 'POST') {
    const sceneId = sceneIdSchema.parse(decodeURIComponent(signalMatch[1] ?? ''))
    assertControllerRole(perspective, 'Sending a signal')
    const runtime = config.registry.get(sceneId)
    if (!runtime) return apiError(404, 'scene_not_found', 'scene not found')
    const raw = await readJson(req)
    const { signal, actor } = buildSignal(sceneId, raw, actorIdForAccessContext(config.accessContext))
    await runtime.publishInteractionSignal(signal, { source: actor.id.startsWith('actor:ai') ? 'ai' : 'operator' })
    return json({ signal }, { status: 202 })
  }

  return null
}

export const handleSceneApi = async (
  req: Request,
  url: URL,
  config: SceneRouteConfig,
): Promise<Response | null> => {
  let release: (() => void) | undefined
  try {
    const match = url.pathname.match(/\/world\/scenes\/([^/]+)(?:\/|$)/)
    if (match && req.method !== 'DELETE' && !url.pathname.endsWith('/reset') && !url.pathname.endsWith('/presence') && !url.pathname.endsWith('/arrangement')) release = config.registry.acquireLease(sceneIdSchema.parse(decodeURIComponent(match[1]!)), 'api')
    return await handleSceneApiInner(req, url, config)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Scene not found:')) return apiError(404, 'scene_not_found', 'scene not found')
    if (isRoleGateRefusal(err)) return apiError(err.status, err.code, err.message, err.details)
    if (err instanceof Error && 'code' in err && err.code === 'storage_budget_exceeded') return apiError(507, 'storage_budget_exceeded', err.message)
    if (err instanceof Error && 'code' in err && err.code === 'history_unavailable') return apiError(503, 'history_unavailable', err.message)
    const sharedScreensRefusal = sharedScreensStatus(err)
    if (sharedScreensRefusal !== null && err instanceof Error && 'code' in err && typeof err.code === 'string') return apiError(sharedScreensRefusal, err.code, err.message)
    if (err instanceof Error && 'code' in err && err.code === 'scene_busy') return apiError(409, 'scene_busy', err.message)
    if (err instanceof Error && 'code' in err && err.code === 'scene_failed') return apiError(409, 'scene_failed', err.message)
    if (err instanceof Error && 'code' in err && typeof err.code === 'string'
      && ['scene_changed', 'scene_unreadable', 'scene_commit_uncertain', 'scene_observer_failed', 'scene_recovery_required', 'scene_closed'].includes(err.code)) return apiError(409, err.code, err.message)
    if (err instanceof Error && 'code' in err && err.code === 'fast_forward_unsupported') return apiError(422, 'fast_forward_unsupported', err.message)
    if (err instanceof SyntaxError) return apiError(400, 'invalid_json', err.message)
    if (err instanceof z.ZodError) return apiError(400, 'invalid_request', zodReason(err))
    throw err
  } finally { release?.() }
}

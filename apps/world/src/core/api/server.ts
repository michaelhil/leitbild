import { resolve, normalize } from 'node:path'
import type { ServerWebSocket } from 'bun'
import { z } from 'zod'
import { actorIdSchema, clientIdSchema, sceneIdSchema, nowIso, type ClientId, type SceneId } from '../model/index.ts'
import type { SceneRegistry } from '../scenes/registry.ts'
import type { SceneRuntime } from '../scenes/runtime.ts'
import {
  createMapArtifactConfigFromEnv,
  createMapArtifactStatus,
  currentPmtilesResponse,
  overviewPmtilesResponse,
  currentTerrainPmtilesResponse,
  currentTerrainRasterTileResponse,
  currentTerrainTileJsonResponse,
  currentVectorTileResponse,
  mapGlyphResponse,
  mapCapabilitiesResponse,
  mapStyleResponse,
  referenceDatasetPmtilesResponse,
  referenceDatasetVectorTileResponse,
  type MapArtifactConfig,
} from '../../map/artifacts.ts'
import { handleSceneApi } from './scene-routes.ts'
import { createSceneRealtimeManager, emptyRealtimeStatus, type ClientPerspective, type RealtimeStatus, type SceneRealtimeManager } from './realtime.ts'
import { assertHoldsRole, isRoleGateRefusal, parseRoleSetParameter, resolveScenePerspective, roleSetParameter } from '../scenes/role-gates.ts'
import { apiError, json } from './responses.ts'
import { workspaceIdSchema, type ModuleFeaturedDefinitionCollection, type WorkspaceId } from '@leitbild/contracts'
import { createOpenAccessContext } from '../workspaces/request-context.ts'
import type { WorldWorkspaceRuntime, WorldWorkspaceRuntimeRegistry } from '../workspaces/runtime-registry.ts'
import { handleWorldActivity, handleWorldFeaturedDefinitions, handleWorldModuleApi } from './workspace-module-api.ts'
import { frameAncestorsFor } from '../external-screens.ts'
import { sharedScreensStatus } from '../scenes/shared-screens.ts'
import { createExternalScreensApi, type ExternalScreens } from './external-screens-api.ts'
import { createSceneStoreApi } from './scene-store-api.ts'
import type { SceneStore } from '../scenes/scene-store.ts'

const capabilityInvokePath = /\/capabilities\/[^/]+\/invoke$/
const workspaceLifecyclePath = /^\/internal\/workspaces\/[^/]+$/
const capabilityInvokeIdleSeconds = 35
const defaultRealtimeInputActorId = actorIdSchema.parse('actor:operator')

interface ServerConfig {
  readonly workspaces: WorldWorkspaceRuntimeRegistry
  /** The bundled featured and listed scenes, served without any Workspace. */
  readonly featuredDefinitions: ModuleFeaturedDefinitionCollection
  readonly port?: number
  readonly bindHost?: string
  readonly uiDistPath?: string
  readonly mapArtifacts?: MapArtifactConfig
  readonly workspaceHostUrl?: string
  /** What other sites' screens may show (scenes/live-surfaces.ts); absent, World offers no external screens. */
  readonly externalScreens?: ExternalScreens
  /** World's store of scenes and the data folder its sessions are read from (scene-store-api.ts); absent, World offers none. */
  readonly sceneStore?: { readonly store: SceneStore; readonly dataDir: string }
}

interface WSData {
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  /** The connection's role set in a scene that declares roles; `role.set` replaces it in place. */
  perspective: ClientPerspective | null
  clientId: ClientId
  runtime: SceneRuntime
  lastInputSequence: number
  closed: boolean
}

const realtimeClientRuntimeInputMessageSchema = z.object({
  type: z.literal('runtime.input'),
  input: z.object({
    type: z.string().min(1).max(128),
    session: z.string().min(1).max(128),
    sequence: z.number().int().nonnegative(),
    payload: z.unknown(),
  }).strict(),
}).strict()

const realtimeClientRoleSetMessageSchema = z.object({
  type: z.literal('role.set'),
  roles: z.array(z.string().min(1).max(128)).max(64),
}).strict()

// Every screen on this connection is out of sight (true), or one is in sight again (false): realtime.ts `rest`.
const realtimeClientRestMessageSchema = z.object({
  type: z.literal('rest'),
  resting: z.boolean(),
}).strict()

const realtimeClientMessageSchema = z.union([
  realtimeClientRuntimeInputMessageSchema,
  realtimeClientRoleSetMessageSchema,
  realtimeClientRestMessageSchema,
])

const websocketText = (message: string | Buffer): string =>
  typeof message === 'string' ? message : message.toString('utf8')

const newRealtimeInputSession = (): ClientId => clientIdSchema.parse(`realtime:${crypto.randomUUID()}`)

const memoryStatus = (): {
  readonly rssBytes: number
  readonly heapTotalBytes: number
  readonly heapUsedBytes: number
  readonly externalBytes: number
  readonly arrayBuffersBytes: number
} => {
  const memory = process.memoryUsage()
  return {
    rssBytes: memory.rss,
    heapTotalBytes: memory.heapTotal,
    heapUsedBytes: memory.heapUsed,
    externalBytes: memory.external,
    arrayBuffersBytes: memory.arrayBuffers,
  }
}

export const createHealthDetails = async (config: {
  readonly registry: SceneRegistry
  readonly realtime?: RealtimeStatus
  readonly mapArtifacts: MapArtifactConfig
}): Promise<{
  readonly ok: true
  readonly generatedAt: string
  readonly process: {
    readonly pid: number
    readonly uptimeSeconds: number
    readonly memory: ReturnType<typeof memoryStatus>
  }
  readonly registry: Awaited<ReturnType<SceneRegistry['status']>>
  readonly realtime: RealtimeStatus
  readonly mapArtifacts: Awaited<ReturnType<typeof createMapArtifactStatus>>
}> => ({
  ok: true,
  generatedAt: new Date().toISOString(),
  process: {
    pid: process.pid,
    uptimeSeconds: process.uptime(),
    memory: memoryStatus(),
  },
  registry: await config.registry.status(),
  realtime: config.realtime ?? emptyRealtimeStatus(),
  mapArtifacts: await createMapArtifactStatus(config.mapArtifacts),
})

const staticContentTypes: Readonly<Record<string, string>> = {
  '.avif': 'image/avif',
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.map': 'application/json',
  '.mjs': 'application/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

export const staticContentTypeForPath = (filePath: string): string => {
  const lowerPath = filePath.toLowerCase()
  const extension = Object.keys(staticContentTypes)
    .find(candidate => lowerPath.endsWith(candidate))
  return extension ? staticContentTypes[extension]! : 'application/octet-stream'
}

/**
 * Everything the UI build puts under assets/world is content-addressed: Vite
 * names each chunk and asset by its hash (vite.config.ts assetsDir), and each
 * public file there carries its own (built-ui-scan.test.ts), so a browser keeps
 * them for good. The HTML pages name the current bundles; they revalidate so
 * an open chat view never starts an older bundle after a deploy.
 */
const contentAddressedDirectory = '/assets/world/'
const staticCacheControl = (servedPath: string): Readonly<Record<string, string>> => {
  if (servedPath.endsWith('.html')) return { 'Cache-Control': 'no-cache' }
  return servedPath.startsWith(contentAddressedDirectory) ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {}
}

const serveStatic = async (pathname: string, uiDistPath: string): Promise<Response | null> => {
  const normalizedPath = /^\/workspaces\/[^/]+\/world\/embed\//.test(pathname)
    ? '/embed.html'
    : pathname.startsWith('/workspaces/') ? '/index.html' : pathname
  const filePath = normalize(`${uiDistPath}${normalizedPath}`)
  if (!filePath.startsWith(uiDistPath)) return new Response('Forbidden', { status: 403 })
  const file = Bun.file(filePath)
  if (!await file.exists()) return null
  return new Response(file, { headers: { 'Content-Type': staticContentTypeForPath(filePath), ...staticCacheControl(filePath.slice(uiDistPath.length)) } })
}

const withSecurityHeaders = (response: Response, pathname: string): Response => {
  // Keep the original body: reconstructing a Bun file response from its stream
  // discards a sliced file's offsets and serves the whole archive for a range.
  response.headers.set('Content-Security-Policy', frameAncestorsFor(pathname))
  response.headers.delete('X-Frame-Options')
  return response
}

export const createServer = (config: ServerConfig): { readonly stop: () => Promise<void>; readonly port: number } => {
  const port = config.port ?? Number(process.env.PORT ?? 3000)
  const bindHost = config.bindHost ?? process.env.LEITBILD_BIND_HOST ?? '0.0.0.0'
  const uiDistPath = resolve(config.uiDistPath ?? `${import.meta.dir}/../../ui/dist`)
  const mapArtifacts = config.mapArtifacts ?? createMapArtifactConfigFromEnv()
  const realtimeByWorkspace = new Map<WorkspaceId, { runtime: WorldWorkspaceRuntime; realtime: SceneRealtimeManager<ServerWebSocket<WSData>> }>()
  const externalScreensApi = config.externalScreens === undefined ? null : createExternalScreensApi({ workspaces: config.workspaces, screens: config.externalScreens })
  const sceneStoreApi = config.sceneStore === undefined ? null : createSceneStoreApi({ ...config.sceneStore, workspaces: config.workspaces })

  const realtimeFor = (workspaceRuntime: WorldWorkspaceRuntime): SceneRealtimeManager<ServerWebSocket<WSData>> => {
    for (const [id, entry] of realtimeByWorkspace) {
      if (config.workspaces.getLoaded(id) !== entry.runtime) { entry.realtime.stop(); realtimeByWorkspace.delete(id) }
    }
    const current = realtimeByWorkspace.get(workspaceRuntime.workspaceId)
    if (current) return current.realtime
    const realtime = createSceneRealtimeManager<ServerWebSocket<WSData>>({
      registry: workspaceRuntime.scenes,
      send: (socket, text) => socket.send(text),
      sendReady: (socket, message, runtime) => {
        if (socket.data.runtime !== runtime) {
          socket.data.runtime = runtime
          socket.data.clientId = newRealtimeInputSession()
        }
        socket.send(JSON.stringify(message.epoch === undefined ? { ...message, inputSession: socket.data.clientId } : message))
      },
      perspectiveOf: socket => socket.data.perspective,
    })
    realtimeByWorkspace.set(workspaceRuntime.workspaceId, { runtime: workspaceRuntime, realtime })
    return realtime
  }

  // A reply belongs to the epoch its request arrived in, so a screen that has
  // since switched roles discards it rather than mixing perspectives.
  const epochStamp = (epoch: number | null): { readonly epoch?: number } =>
    epoch === null ? {} : { epoch }

  const sendRealtimeInputError = (
    socket: ServerWebSocket<WSData>,
    inputType: string | undefined,
    message: string,
    epoch: number | null,
  ): void => {
    socket.send(JSON.stringify({
      type: 'runtime.input.error',
      workspaceId: socket.data.workspaceId,
      sceneId: socket.data.sceneId,
      ...(inputType === undefined ? {} : { inputType }),
      message,
      ...epochStamp(epoch),
    }))
  }

  const sendRoleRefusal = (socket: ServerWebSocket<WSData>, error: { readonly code: string; readonly message: string; readonly details?: unknown }): void => {
    socket.send(JSON.stringify({
      type: 'role.refused',
      workspaceId: socket.data.workspaceId,
      sceneId: socket.data.sceneId,
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
      ...epochStamp(socket.data.perspective?.epoch ?? null),
    }))
  }

  /** Swaps a connection's role set in place and answers with a fresh ready snapshot in a new epoch. */
  const setConnectionRoles = (socket: ServerWebSocket<WSData>, requested: ReadonlyArray<string>): void => {
    const workspaceRuntime = config.workspaces.getLoaded(socket.data.workspaceId)
    const runtime = workspaceRuntime?.scenes.get(socket.data.sceneId)
    if (!workspaceRuntime || !runtime) {
      sendRoleRefusal(socket, { code: 'scene_not_found', message: 'scene not found' })
      return
    }
    let perspective
    try {
      perspective = resolveScenePerspective(runtime.roles(), requested)
      assertHoldsRole(perspective)
    } catch (error) {
      if (!isRoleGateRefusal(error)) throw error
      sendRoleRefusal(socket, error)
      return
    }
    if (perspective.kind !== 'roles') throw new Error('a role set resolved without roles')
    // The new epoch's first message is its ready snapshot: nothing is sent in
    // between, and a failed send leaves the connection in its old epoch.
    const previous = socket.data.perspective
    socket.data.perspective = { roleIds: perspective.roleIds, epoch: (previous?.epoch ?? 0) + 1 }
    try {
      realtimeFor(workspaceRuntime).sendReady(socket.data.sceneId, socket)
    } catch (error) {
      socket.data.perspective = previous
      sendRoleRefusal(socket, { code: 'realtime_unavailable', message: error instanceof Error ? error.message : String(error) })
    }
  }

  const handleRealtimeClientMessage = async (
    socket: ServerWebSocket<WSData>,
    message: string | Buffer,
  ): Promise<void> => {
    // The perspective in force when this message arrived.
    const perspective = socket.data.perspective
    const epoch = perspective?.epoch ?? null
    const receivedAt = nowIso()
    let parsed
    try {
      parsed = realtimeClientMessageSchema.parse(JSON.parse(websocketText(message)) as unknown)
    } catch (err) {
      sendRealtimeInputError(socket, undefined, err instanceof Error ? err.message : String(err), epoch)
      return
    }
    if (parsed.type === 'role.set') {
      setConnectionRoles(socket, parsed.roles)
      return
    }
    if (parsed.type === 'rest') {
      realtimeByWorkspace.get(socket.data.workspaceId)?.realtime.rest(socket.data.sceneId, socket, parsed.resting)
      return
    }
    const { workspaceId, sceneId, runtime, clientId } = socket.data
    const isCurrent = () => !socket.data.closed && socket.readyState === WebSocket.OPEN
      && socket.data.clientId === clientId && socket.data.perspective === perspective
      && config.workspaces.getLoaded(workspaceId)?.scenes.get(sceneId) === runtime
    if (!isCurrent() || (perspective === null && parsed.input.session !== clientId)) {
      sendRealtimeInputError(socket, parsed.input.type, 'This connection no longer represents the active scene', epoch)
      return
    }
    if (parsed.input.sequence <= socket.data.lastInputSequence) return
    socket.data.lastInputSequence = parsed.input.sequence
    try {
      await runtime.receiveRealtimeInput({
        type: parsed.input.type, at: receivedAt, actorId: defaultRealtimeInputActorId, clientId,
        isCurrent, payload: parsed.input.payload,
      })
    } catch (err) {
      sendRealtimeInputError(socket, parsed.input.type, err instanceof Error ? err.message : String(err), epoch)
    }
  }

  const server = Bun.serve<WSData>({
    port,
    hostname: bindHost,
    // An error nobody answered for is logged; Bun's own page would show its text and where it arose to whoever asked.
    development: false,
    async fetch(req, serverApi) {
      const url = new URL(req.url)
      const secure = (response: Response): Response => withSecurityHeaders(response, url.pathname)
      if (url.pathname === '/health') {
        return secure(json({
          ok: true,
          mapArtifacts: await createMapArtifactStatus(mapArtifacts),
        }))
      }
      if (url.pathname === '/health/details') {
        const workspaces = await config.workspaces.list()
        return secure(json({
          ok: true,
          generatedAt: new Date().toISOString(),
          process: { pid: process.pid, uptimeSeconds: process.uptime(), memory: memoryStatus() },
          mapArtifacts: await createMapArtifactStatus(mapArtifacts),
          workspaces: await Promise.all(workspaces.map(async workspace => {
            const runtime = config.workspaces.getLoaded(workspace.workspaceId)
            return {
              workspaceId: workspace.workspaceId,
              moduleId: workspace.moduleId,
              createdAt: workspace.createdAt,
              loaded: runtime !== undefined,
              ...(runtime === undefined ? {} : { registry: await runtime.scenes.status() }),
              realtime: realtimeByWorkspace.get(workspace.workspaceId)?.realtime.status() ?? emptyRealtimeStatus(),
            }
          })),
        }))
      }
      // Bun drops a request idle for 10 s. A Capability may answer later than
      // that (world.scene.wait holds up to 20 s); the Host's gateway
      // waits 30 s, so an invocation may stay open a little longer.
      if (req.method === 'POST' && capabilityInvokePath.test(url.pathname)) serverApi.timeout(req, capabilityInvokeIdleSeconds)
      // The gateway waits as long for a Workspace lifecycle answer: a removal
      // still stopping scenes must not be cut off and read as a lost connection.
      if ((req.method === 'PUT' || req.method === 'DELETE') && workspaceLifecyclePath.test(url.pathname)) serverApi.timeout(req, capabilityInvokeIdleSeconds)
      const featuredResponse = handleWorldFeaturedDefinitions(req, url, config.featuredDefinitions)
      if (featuredResponse) return secure(featuredResponse)
      if (externalScreensApi !== null) {
        try {
          const externalScreensResponse = await externalScreensApi(req, url)
          if (externalScreensResponse) return secure(externalScreensResponse)
        } catch (err) {
          const sharedScreensRefusal = sharedScreensStatus(err)
          if (sharedScreensRefusal !== null && err instanceof Error && 'code' in err && typeof err.code === 'string') return secure(apiError(sharedScreensRefusal, err.code, err.message))
          if (err instanceof Error && err.message.startsWith('World Module not provisioned:')) return secure(apiError(404, 'workspace_not_found', 'World is not enabled in this Workspace'))
          if (err instanceof Error && 'code' in err && (err.code === 'workspace_closing' || err.code === 'scene_busy')) return secure(apiError(409, err.code, err.message))
          if (err instanceof Error && 'code' in err && err.code === 'workspace_capacity_exceeded') return secure(apiError(503, 'workspace_capacity_exceeded', err.message))
          if (err instanceof Error && 'code' in err && err.code === 'storage_budget_exceeded') return secure(apiError(507, 'storage_budget_exceeded', err.message))
          throw err
        }
      }
      if (sceneStoreApi !== null) {
        const sceneStoreResponse = await sceneStoreApi(req, url)
        if (sceneStoreResponse) return secure(sceneStoreResponse)
      }
      const activityResponse = await handleWorldActivity(req, url, config.workspaces)
      if (activityResponse) return secure(activityResponse)
      const workspaceModuleResponse = await handleWorldModuleApi(req, url, config.workspaces)
      if (workspaceModuleResponse) return secure(workspaceModuleResponse)
      if ((url.pathname === '/' || url.pathname === '/index.html') && req.method === 'GET') {
        const location = config.workspaceHostUrl ?? process.env.WORKSPACE_HOST_URL
        return location
          ? secure(new Response(null, { status: 303, headers: { Location: location } }))
          : secure(apiError(404, 'workspace_host_required', 'Open this Module through the Workspace Host'))
      }
      if (url.pathname === '/map/capabilities.json') return secure(await mapCapabilitiesResponse(mapArtifacts))
      if (url.pathname === '/map/style.json') return secure(await mapStyleResponse(url.searchParams.get('theme'), mapArtifacts))
      if (url.pathname.startsWith('/map/tiles/')) {
        const tileResponse = await currentVectorTileResponse(req, url, mapArtifacts)
        if (tileResponse) return secure(tileResponse)
      }
      if (url.pathname === '/map/tiles/current.pmtiles') return secure(await currentPmtilesResponse(req, mapArtifacts))
      if (url.pathname === '/map/tiles/overview.pmtiles') return secure(await overviewPmtilesResponse(req, mapArtifacts))
      if (url.pathname === '/map/terrain/current.pmtiles') return secure(await currentTerrainPmtilesResponse(req, mapArtifacts))
      if (url.pathname === '/map/terrain/current/tiles.json') return secure(await currentTerrainTileJsonResponse(mapArtifacts))
      if (url.pathname.startsWith('/map/terrain/current/')) {
        const terrainResponse = await currentTerrainRasterTileResponse(url, mapArtifacts)
        if (terrainResponse) return secure(terrainResponse)
      }
      if (url.pathname.startsWith('/map/datasets/')) {
        const referenceVectorTileResponse = await referenceDatasetVectorTileResponse(req, url)
        if (referenceVectorTileResponse) return secure(referenceVectorTileResponse)
        const referenceTilesResponse = await referenceDatasetPmtilesResponse(req, url)
        if (referenceTilesResponse) return secure(referenceTilesResponse)
      }
      if (url.pathname.startsWith('/map/fonts/')) {
        const glyphResponse = await mapGlyphResponse(url, mapArtifacts)
        if (glyphResponse) return secure(glyphResponse)
      }

      const workspaceScopeMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/world(?:\/|$)/)
      if (workspaceScopeMatch) {
        const workspaceIdResult = workspaceIdSchema.safeParse(decodeURIComponent(workspaceScopeMatch[1] ?? ''))
        if (!workspaceIdResult.success) return secure(apiError(400, 'invalid_request', workspaceIdResult.error.message))
        const workspaceId = workspaceIdResult.data
        try {
          return await config.workspaces.withRuntime(workspaceId, async workspaceRuntime => {
        const realtime = realtimeFor(workspaceRuntime)
      const sceneApiResponse = await handleSceneApi(req, url, {
          registry: workspaceRuntime.scenes,
          accessContext: createOpenAccessContext(workspaceId, req),
          roleHolders: sceneId => realtime.roleHolders(sceneId),
      })
      if (sceneApiResponse) {
        realtime.reconcile()
        return secure(sceneApiResponse)
      }

        if (url.pathname === `/api/workspaces/${encodeURIComponent(workspaceId)}/world/ws`) {
        const rawSceneId = url.searchParams.get('scene')
        if (!rawSceneId) return secure(new Response('Missing scene', { status: 400 }))
          const sceneIdResult = sceneIdSchema.safeParse(rawSceneId)
          if (!sceneIdResult.success) return secure(new Response('Invalid scene id', { status: 400 }))
          const sceneId = sceneIdResult.data
          let entered
          try {
            entered = await workspaceRuntime.scenes.enter(sceneId, (roles): ClientPerspective | null => {
              const resolved = resolveScenePerspective(roles, parseRoleSetParameter(url.searchParams.get(roleSetParameter)))
              assertHoldsRole(resolved)
              return resolved.kind === 'roles' ? { roleIds: resolved.roleIds, epoch: 1 } : null
            })
          } catch (err) {
            if ((err as Error).message.startsWith('Scene not found:')) {
              return secure(new Response('Scene not found', { status: 404 }))
            }
            if (isRoleGateRefusal(err)) return secure(apiError(err.status, err.code, err.message, err.details))
            throw err
          }
        const upgraded = serverApi.upgrade(req, { data: {
          workspaceId, sceneId, perspective: entered.as, runtime: entered.runtime,
          clientId: newRealtimeInputSession(), lastInputSequence: -1, closed: false,
        } })
        return upgraded ? undefined : secure(new Response('WebSocket upgrade failed', { status: 400 }))
        }
        return secure(new Response('Not found', { status: 404 }))
          })
        } catch (err) {
          if ((err as Error).message.startsWith('World Module not provisioned:')) return secure(apiError(404, 'workspace_not_found', 'World is not enabled in this Workspace'))
          if (err instanceof Error && 'code' in err && err.code === 'workspace_closing') return secure(apiError(409, 'workspace_closing', err.message))
          if (err instanceof Error && 'code' in err && err.code === 'workspace_capacity_exceeded') return secure(apiError(503, 'workspace_capacity_exceeded', err.message))
          if (err instanceof Error && 'code' in err && (err.code === 'scene_failed' || err.code === 'scene_unreadable')) return secure(apiError(409, err.code, err.message))
          const sharedScreensRefusal = sharedScreensStatus(err)
          if (sharedScreensRefusal !== null && err instanceof Error && 'code' in err && typeof err.code === 'string') return secure(apiError(sharedScreensRefusal, err.code, err.message))
          throw err
        }
      }

      const staticResponse = await serveStatic(url.pathname, uiDistPath)
      if (staticResponse) return secure(staticResponse)
      return secure(new Response('Not found', { status: 404 }))
    },
    websocket: {
      open(socket) {
        const workspaceRuntime = config.workspaces.getLoaded(socket.data.workspaceId)
        if (workspaceRuntime?.scenes.get(socket.data.sceneId) !== socket.data.runtime) {
          return socket.close(1011, 'Scene runtime unavailable')
        }
        realtimeFor(workspaceRuntime).addClient(socket.data.sceneId, socket)
      },
      close(socket) {
        socket.data.closed = true
        realtimeByWorkspace.get(socket.data.workspaceId)?.realtime.removeClient(socket.data.sceneId, socket)
      },
      message(socket, message) {
        void handleRealtimeClientMessage(socket, message)
      },
    },
  })

  let stopping: Promise<void> | undefined
  return {
    port: server.port ?? port,
    stop: () => {
      stopping ??= (async () => {
        // Stop admitting work and detach viewers before draining operations and
        // checkpointing plugin mechanics together with the final scene clock.
        const stopped = server.stop(true)
        for (const { realtime } of realtimeByWorkspace.values()) realtime.stop()
        realtimeByWorkspace.clear()
        await config.workspaces.shutdown()
        await stopped
      })()
      return stopping
    },
  }
}

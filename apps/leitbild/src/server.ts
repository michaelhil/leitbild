import { normalize, resolve } from 'node:path'
import { z } from 'zod'
import {
  accessContextSchema,
  capabilityIdSchema,
  moduleIdSchema,
  newRequestId,
  workspaceIdSchema,
  workspaceCapabilityInvocationRequestSchema,
} from '@leitbild/contracts'
import { isHostError, jsonError } from './errors.ts'
import type { WorkspaceHost } from './host.ts'
import { knowledgeResponse } from './knowledge-api.ts'
import type { OfSocket } from './letting-in/pass-on.ts'
import type { SwitchedOn } from './letting-in/switched-on.ts'

const contentTypeFor = (path: string): string => {
  if (path.endsWith('.html')) return 'text/html; charset=utf-8'
  if (path.endsWith('.css')) return 'text/css; charset=utf-8'
  if (path.endsWith('.js') || path.endsWith('.mjs')) return 'application/javascript; charset=utf-8'
  if (path.endsWith('.svg')) return 'image/svg+xml'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.avif')) return 'image/avif'
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg'
  if (path.endsWith('.ico')) return 'image/x-icon'
  if (path.endsWith('.woff2')) return 'font/woff2'
  return 'application/octet-stream'
}

// The page at `/` is the Landing page, or the scene page when the address has `scene` (ui/main.ts decides);
// a GET of it only serves the file, so a link preview or a crawler starts no session.
const serveUi = async (pathname: string, uiDistPath: string): Promise<Response | null> => {
  const applicationRoute = pathname === '/' || pathname === '/wiki'
  const relativePath = applicationRoute ? '/index.html' : pathname
  if (!relativePath.startsWith('/assets/') && relativePath !== '/index.html' && relativePath !== '/favicon.ico') return null
  const filePath = normalize(`${uiDistPath}${relativePath}`)
  if (!filePath.startsWith(uiDistPath)) return new Response('Forbidden', { status: 403 })
  const file = Bun.file(filePath)
  if (!await file.exists()) {
    return applicationRoute
      ? Response.json({ error: { code: 'workspace_ui_unavailable', message: 'Build the Workspace Host UI before starting the server' } }, { status: 503 })
      : null
  }
  return new Response(file, {
    headers: {
      'Content-Type': contentTypeFor(filePath),
      'Cache-Control': relativePath === '/index.html' ? 'no-store' : 'public, max-age=31536000, immutable',
    },
  })
}

// An exact content ETag lets a client revalidate a catalogue it already holds.
const revalidatedJson = (request: Request, body: string, cacheControl: string): Response => {
  const etag = '"' + new Bun.CryptoHasher('sha256').update(body).digest('hex') + '"'
  const headers = { ETag: etag, 'Cache-Control': cacheControl, 'Content-Type': 'application/json' }
  return request.headers.get('if-none-match') === etag
    ? new Response(null, { status: 304, headers })
    : new Response(body, { headers })
}

const parseJson = async (request: Request): Promise<unknown> => {
  try {
    return await request.json()
  } catch (error) {
    throw error instanceof SyntaxError ? error : new SyntaxError('Request body must be valid JSON')
  }
}

// Bun drops a request idle for 10 s. A Module Capability may answer later than
// that (World's run wait holds up to 20 s); the gateway gives a Module 30 s.
const capabilityInvokeIdleSeconds = 35

export const createWorkspaceHostServer = (config: {
  readonly host: WorkspaceHost
  readonly port?: number
  readonly bindHost?: string
  readonly uiDistPath?: string
  /** The manual served at `GET /llms.txt` (apps/leitbild/manual/llms.txt). */
  readonly manualPath: string
  /** The new way in, at addresses of its own (letting-in/switched-on.ts); absent, those are not found. */
  readonly lettingIn?: SwitchedOn
}) => {
  const uiDistPath = resolve(config.uiDistPath ?? `${import.meta.dir}/ui/dist`)
  return Bun.serve<OfSocket>({
    port: config.port ?? 3100,
    hostname: config.bindHost ?? '127.0.0.1',
    // Only a request that `lettingIn` answers ever opens a socket.
    websocket: config.lettingIn?.websocket ?? { data: {} as OfSocket, message: () => undefined },
    async fetch(request, server) {
      const url = new URL(request.url)
      try {
        if (config.lettingIn?.has(url.pathname)) return await config.lettingIn.answers(request, server)

        if (url.pathname === '/health' && request.method === 'GET') {
          return Response.json({ status: 'ok', workspaces: config.host.list().length })
        }

        // The manual agents read first (contract: The manual), always as it is on disk.
        if (url.pathname === '/llms.txt' && request.method === 'GET') {
          return new Response(Bun.file(config.manualPath), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' } })
        }

        const front = config.lettingIn?.front, led = request.method === 'GET' ? front?.leads(url) : undefined
        if (led) return led
        const uiResponse = request.method === 'GET' ? await serveUi(url.pathname, uiDistPath) : null
        if (uiResponse) return front?.told(url, uiResponse) ?? uiResponse

        if (url.pathname.startsWith('/api/knowledge/') && request.method === 'GET') return knowledgeResponse(request)

        if (url.pathname === '/api/featured-definitions' && request.method === 'GET') {
          return revalidatedJson(request, JSON.stringify(await config.host.featuredDefinitions()), 'public, no-cache')
        }
        // What runs now changes from one moment to the next: never served from a cache.
        if (url.pathname === '/api/modules' && request.method === 'GET') {
          return Response.json({ modules: config.host.installedModuleIds().map(moduleId => ({ id: moduleId })) })
        }
        if (url.pathname === '/api/workspaces' && request.method === 'GET') {
          return Response.json({ workspaces: config.host.list() })
        }

        const invocationMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/capabilities\/([^/]+)\/invoke$/)
        if (invocationMatch && request.method === 'POST') {
          server.timeout(request, capabilityInvokeIdleSeconds)
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(invocationMatch[1] ?? ''))
          const capabilityId = capabilityIdSchema.parse(decodeURIComponent(invocationMatch[2] ?? ''))
          const requestInput = workspaceCapabilityInvocationRequestSchema.parse(await parseJson(request))
          const input = {
            ...(requestInput.definition === undefined ? {} : { definition: requestInput.definition }),
            ...(requestInput.resource === undefined ? {} : { resource: requestInput.resource }),
            ...(requestInput.expectedRevision === undefined ? {} : { expectedRevision: requestInput.expectedRevision }),
            ...(requestInput.idempotencyKey === undefined ? {} : { idempotencyKey: requestInput.idempotencyKey }),
            input: requestInput.input,
          }
          const access = accessContextSchema.parse({
            workspaceId,
            requestId: newRequestId(),
            actor: requestInput.actor ?? { kind: 'anonymous' },
            client: { id: 'workspace-host', kind: 'service' },
          })
          return Response.json(await config.host.invoke(workspaceId, capabilityId, input, access, request.signal))
        }

        const resourcesMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/resources$/)
        if (resourcesMatch && request.method === 'GET') {
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(resourcesMatch[1] ?? ''))
          const moduleId = url.searchParams.has('moduleId') ? moduleIdSchema.parse(url.searchParams.get('moduleId')) : undefined
          return Response.json(await config.host.resources(workspaceId, moduleId))
        }
        const definitionsMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/definitions$/)
        if (definitionsMatch && request.method === 'GET') {
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(definitionsMatch[1] ?? ''))
          const moduleId = url.searchParams.has('moduleId') ? moduleIdSchema.parse(url.searchParams.get('moduleId')) : undefined
          return Response.json(await config.host.definitions(workspaceId, moduleId))
        }
        const capabilitiesMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/capabilities$/)
        if (capabilitiesMatch && request.method === 'GET') {
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(capabilitiesMatch[1] ?? ''))
          const moduleId = url.searchParams.has('moduleId') ? moduleIdSchema.parse(url.searchParams.get('moduleId')) : undefined
          return revalidatedJson(request, JSON.stringify(await config.host.capabilities(workspaceId, moduleId)), 'private, no-cache')
        }

        const moduleMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)\/modules\/([^/]+)(\/retry)?$/)
        if (moduleMatch) {
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(moduleMatch[1] ?? ''))
          const moduleId = moduleIdSchema.parse(decodeURIComponent(moduleMatch[2] ?? ''))
          const retry = moduleMatch[3] !== undefined
          if (retry && request.method === 'POST') return Response.json({ workspace: await config.host.retryModule(workspaceId, moduleId) })
        }

        const workspaceApiMatch = url.pathname.match(/^\/api\/workspaces\/([^/]+)$/)
        if (workspaceApiMatch) {
          const workspaceId = workspaceIdSchema.parse(decodeURIComponent(workspaceApiMatch[1] ?? ''))
          if (request.method === 'GET') {
            const workspace = config.host.get(workspaceId)
            return workspace ? Response.json({ workspace }) : jsonError(404, 'workspace_not_found', 'Workspace not found')
          }
        }
        return jsonError(404, 'route_not_found', 'Route not found')
      } catch (error) {
        if (error instanceof z.ZodError || error instanceof SyntaxError) {
          return jsonError(400, 'invalid_request', error.message)
        }
        if (isHostError(error)) {
          return jsonError(error.status, error.code, error.message, error.retryable, error.details)
        }
        console.error('Workspace Host request failed', error)
        return jsonError(500, 'internal_error', 'Internal Workspace Host error')
      }
    },
  })
}

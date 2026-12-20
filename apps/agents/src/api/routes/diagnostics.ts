// Diagnostic endpoints. Read-only introspection of agent tool surfaces
// and recent evals — the "no more SSH" layer.
//
// GET /agents/:name/surface?roomId=:id
//   Pure, no eval triggered. Answers "what does this agent actually see
//   when invoked in this room, and why" with per-tool plugin attribution.
//
// GET /diagnostics/evals/recent?limit=20&agent=:name
//   per-Workspace ring buffer of the last N agent evals, newest first.
//   Filterable by agent name.
//
// GET /diagnostics/evals/:traceId
//   Single eval trace — context_ready messages, tool calls, warnings,
//   outcome. The traceId is broadcast on every agent_activity event so
//   the UI can deep-link.

import { json, errorResponse } from './helpers.ts'
import { introspectAgentSurface } from '../../diagnostics/surface-introspect.ts'
import type { RouteEntry } from './types.ts'

export const diagnosticRoutes: RouteEntry[] = [
  {
    method: 'GET',
    pattern: /^\/agents\/([^/]+)\/surface$/,
    handler: (req, match, { system }) => {
      const name = decodeURIComponent(match[1]!)
      const url = new URL(req.url)
      const roomId = url.searchParams.get('roomId')
      if (!roomId) return errorResponse('roomId query parameter required', 400)
      const result = introspectAgentSurface(system, name, roomId)
      if ('error' in result) return errorResponse(result.error, 404)
      return json(result)
    },
  },
  {
    method: 'GET',
    pattern: /^\/diagnostics\/evals\/recent$/,
    handler: (req, _match, { system }) => {
      const url = new URL(req.url)
      const limit = Number(url.searchParams.get('limit') ?? '20')
      const agent = url.searchParams.get('agent') ?? undefined
      // The in-memory ring is bounded. Resolve Room existence before paging,
      // including late events retained after their Room was removed.
      const records = system.evalBuffer.listRecent({
        limit: Infinity,
        ...(agent ? { agent } : {}),
      }).filter(record => record.roomId === undefined || system.rooms.getRoom(record.roomId) !== undefined)
        .slice(0, Number.isFinite(limit) && limit > 0 ? Math.min(limit, 100) : 20)
      return json({ records })
    },
  },
  {
    method: 'GET',
    pattern: /^\/diagnostics\/evals\/([^/]+)$/,
    handler: (_req, match, { system }) => {
      const traceId = decodeURIComponent(match[1]!)
      const rec = system.evalBuffer.getByTraceId(traceId)
      if (!rec || rec.roomId !== undefined && system.rooms.getRoom(rec.roomId) === undefined) return errorResponse(`trace "${traceId}" not found`, 404)
      return json(rec)
    },
  },
]

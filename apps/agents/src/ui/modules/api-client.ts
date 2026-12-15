import { focusedRoomFor } from './focused-room.ts'

const workspaceIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const currentWorkspaceId = (): string => {
  if (typeof location === 'undefined') throw new Error('Leitbild Workspace URL is unavailable')
  const match = location.pathname.match(/^\/workspaces\/([^/]+)\/agents$/)
  const value = match ? decodeURIComponent(match[1] ?? '') : ''
  if (!workspaceIdPattern.test(value)) {
    throw new Error('Leitbild Workspace URL is missing or invalid')
  }
  return value
}

const isDeploymentPath = (path: string): boolean =>
  path === '/auth'
  || path === '/system/info'
  || path === '/system/diagnostics'

export const apiPath = (path: string): string => {
  if (!path.startsWith('/')) throw new Error(`API path must start with /: ${path}`)
  return isDeploymentPath(path)
    ? `/api${path}`
    : `/api/workspaces/${currentWorkspaceId()}/agents${path}`
}

export const apiFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> => {
  if (typeof input !== 'string') return fetch(input, init)
  return fetch(input.startsWith('/') ? apiPath(input) : input, init).then(noticeSharedChangesClosed)
}

/** Settings that are one for everybody are closed on a shared site: every
 *  page that tries says so in the same words, whatever it does with the answer. */
export const SHARED_CHANGES_CLOSED_EVENT = 'leitbild:shared-changes-closed'
const noticeSharedChangesClosed = async (response: Response): Promise<Response> => {
  if (response.status !== 403 || typeof window === 'undefined') return response
  const body = await response.clone().json().catch(() => null) as { code?: unknown; error?: unknown } | null
  if (body?.code === 'shared_changes_closed' && typeof body.error === 'string') window.dispatchEvent(new CustomEvent(SHARED_CHANGES_CLOSED_EVENT, { detail: body.error }))
  return response
}

export const workspaceRealtimeUrl = (sessionToken: string): string => {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const query = new URLSearchParams()
  if (sessionToken) query.set('session', sessionToken)
  const roomId = focusedRoomFor(new URL(location.href).searchParams)
  if (roomId === null) throw new Error('Focused Room URL is missing its Room ID')
  if (roomId !== undefined) query.set('room', roomId)
  const suffix = query.size > 0 ? `?${query}` : ''
  return `${protocol}//${location.host}/api/workspaces/${currentWorkspaceId()}/agents/ws${suffix}`
}

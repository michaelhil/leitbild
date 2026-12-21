// Hands a question to the Leitbild Assistant from a page without a scene (the wiki, the Getting started guide): a
// new conversation in the one Workspace, shown on the Assistant's own page. Where it came from is visible text in
// the message, not a hidden field: the user sees exactly what the model gets.

import { readHostJson } from './host-json.ts'

export interface WikiAssistantPage {
  readonly path: string
  readonly title: string
  readonly revision: string
}

export type AssistantOrigin =
  /** The wiki's Assistant button; the page reference is unchanged from before. */
  | { readonly kind: 'wiki'; readonly page: WikiAssistantPage | null }
  /** A prompt chip on the guide's Ask page. */
  | { readonly kind: 'guide-suggestion' }
  /** A typed question; the last guide page viewed in this modal session, if any. */
  | { readonly kind: 'guide-question'; readonly lastPageTitle: string | null }

export const ASSISTANT_OPEN_CAPABILITY = 'agents.assistance.open'
/** Agents names a new conversation exactly this (1–80 characters); a repeated name gets "-2". */
export const CONVERSATION_TITLE_MAX = 80

/**
 * A distinctive name for a new conversation: where it was asked from ("Getting started: ", "Wiki: ") and the
 * question's first words, cut at a word boundary within 80 characters.
 */
export const conversationTitle = (prefix: string, text: string): string => {
  const question = text.trim().replace(/\s+/g, ' ')
  const room = CONVERSATION_TITLE_MAX - prefix.length
  if (question.length <= room) return `${prefix}${question}`
  const cut = question.slice(0, room - 1)
  const boundary = cut.lastIndexOf(' ')
  return `${prefix}${(boundary > room / 2 ? cut.slice(0, boundary) : cut).replace(/[\s,;:.–-]+$/, '')}…`
}
export const guideConversationTitle = (text: string): string => conversationTitle('Getting started: ', text)

/** The message sent. The wiki form is a visible reference, not a copy of the wiki or an extra system instruction. */
export const assistantPrompt = (text: string, origin: AssistantOrigin): string => {
  if (origin.kind === 'wiki') {
    const page = origin.page
    if (!page) return text
    return `${text}\n\nWiki page I am viewing: ${page.title}\nSource: knowledge/${page.path}\nKnowledge revision: ${page.revision}`
  }
  if (origin.kind === 'guide-suggestion') return `${text}\n\nAsked from: Getting started guide · suggested question`
  const viewed = origin.lastPageTitle === null ? 'no page viewed' : `last page viewed: “${origin.lastPageTitle}”`
  return `${text}\n\nAsked from: Getting started guide · own question · ${viewed}`
}

/** The Assistant's own page of the conversation, in the one Workspace. */
export const assistantDestination = (workspaceId: string, roomId: string): string =>
  `/workspaces/${encodeURIComponent(workspaceId)}/agents?${new URLSearchParams({ room: roomId, view: 'focused' })}`

export type AssistantHandoffStep = { readonly kind: 'opening-conversation' } | { readonly kind: 'sending-question' }

/** One status sentence per step (a11y M3). */
export const handoffStatusText = (step: AssistantHandoffStep): string =>
  step.kind === 'opening-conversation' ? 'Opening a new conversation…' : 'Sending your question…'

export interface AssistantHandoffRequest {
  readonly text: string
  readonly origin: AssistantOrigin
  /** Name of the new conversation (1–80 characters); defaults to `guideConversationTitle(text)`. */
  readonly title?: string
}

export interface AssistantHandoffPorts {
  readonly fetch: (input: string, init?: RequestInit) => Promise<Response>
  readonly signal?: AbortSignal
  readonly onstep?: (step: AssistantHandoffStep) => void
}

export interface AssistantHandoff {
  readonly roomId: string
  /** The conversation's page; the caller navigates. */
  readonly destination: string
}

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined

/**
 * Checks that the one Workspace publishes the Workspace-scoped `agents.assistance.open`, and invokes it as the human
 * with a new, titled conversation. Errors are thrown as-is for `error-text.ts`; nothing is retried.
 */
export const openAssistantConversation = async (
  request: AssistantHandoffRequest,
  ports: AssistantHandoffPorts,
): Promise<AssistantHandoff> => {
  const text = request.text.trim()
  if (!text) throw new Error('Type a question first')
  const title = (request.title ?? guideConversationTitle(text)).trim()
  if (title.length === 0 || title.length > CONVERSATION_TITLE_MAX) {
    throw new Error(`A conversation title has 1–${CONVERSATION_TITLE_MAX} characters`)
  }
  // Loaded on first use, so the landing page's first paint does not carry the contracts.
  const { RESERVED_WORKSPACE } = await import('@leitbild/contracts')
  const workspaceId = RESERVED_WORKSPACE.id
  const encoded = encodeURIComponent(workspaceId)
  const init = (body?: unknown): RequestInit => ({
    ...(body === undefined ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    ...(ports.signal ? { signal: ports.signal } : {}),
  })

  ports.onstep?.({ kind: 'opening-conversation' })
  const listing = await readHostJson(await ports.fetch(`/api/workspaces/${encoded}/capabilities?moduleId=agents`, init()))
  const capabilities = field(listing, 'capabilities')
  const open = Array.isArray(capabilities)
    ? capabilities.find(capability => field(capability, 'id') === ASSISTANT_OPEN_CAPABILITY)
    : undefined
  if (open === undefined || field(field(open, 'scope'), 'kind') !== 'workspace') {
    throw Object.assign(new Error('The Leitbild Assistant is not available right now.'), { code: 'assistant_unavailable' })
  }

  ports.onstep?.({ kind: 'sending-question' })
  const response = await readHostJson(await ports.fetch(
    `/api/workspaces/${encoded}/capabilities/${ASSISTANT_OPEN_CAPABILITY}/invoke`,
    init({ input: { prompt: assistantPrompt(text, request.origin), conversation: 'new', title }, actor: { kind: 'human' } }),
  ))
  const resource = field(field(response, 'result'), 'resource')
  const roomId = field(resource, 'id')
  if (typeof roomId !== 'string' || field(resource, 'workspaceId') !== workspaceId) {
    throw new Error('The Assistant did not return a conversation.')
  }
  return { roomId, destination: assistantDestination(workspaceId, roomId) }
}

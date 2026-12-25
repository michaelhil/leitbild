import { json, errorResponse, parseBody } from './helpers.ts'
import { MESSAGE_TYPES } from '../../core/types/messaging.ts'
import { validateAttachments, validateTarget } from '../ws-commands/validate.ts'
import type { RouteEntry } from './types.ts'

export const messageRoutes: RouteEntry[] = [
  {
    method: 'POST',
    pattern: /^\/messages$/,
    handler: async (req, _match, { system }) => {
      // Checked as the socket path checks a post (ws-commands/validate.ts): what
      // is stored here unchecked is refused by every later save of the Workspace.
      const body = await parseBody(req)
      const { content, senderId, senderName } = body
      if (typeof content !== 'string' || content === '' || typeof senderId !== 'string' || senderId === '') return errorResponse('content and senderId are required and must be strings')
      if (senderName !== undefined && typeof senderName !== 'string') return errorResponse('senderName must be a string when present')
      const type = MESSAGE_TYPES.find(known => known === (body.messageType ?? 'chat'))
      if (type === undefined) return errorResponse(`messageType must be one of ${MESSAGE_TYPES.join(', ')} when present`)
      const target = validateTarget(body.target)
      if (!target.ok) return errorResponse(target.error)
      const attachments = validateAttachments(body.attachments)
      if (!attachments.ok) return errorResponse(attachments.error)
      const senderAgent = system.team.getAgent(senderId)
      // Arbitrary metadata is no longer accepted; external callers that need
      // typed fields (stepPrompt, provider, …) can send them as top-level
      // keys which flow through Message's Omit-derived PostParams.
      const messages = system.routeMessage(target.value, {
        senderId,
        senderName: senderName ?? senderAgent?.name,
        content,
        type,
        ...(attachments.value.length > 0 ? { attachments: attachments.value } : {}),
      })
      return json(messages, 201)
    },
  },
]

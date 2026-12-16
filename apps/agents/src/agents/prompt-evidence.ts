import {
  presentationPromptEvidenceInputSchema, presentationPromptEvidenceSchema,
  type PresentationPromptEvidence, type WorkspaceId,
} from '@leitbild/contracts'
import type { RoomDirectory } from '../core/rooms/directory.ts'
import type { ExecutionStore } from '../core/executions/store.ts'

const key = (value: { workspaceId: string; moduleId: string; type: string; id: string }): string =>
  `${value.workspaceId}:${value.moduleId}:${value.type}:${value.id}`
const fail = (code: string, message: string): never => { throw Object.assign(new Error(message), { code }) }

/** Reads canonical retained Messages and their actual execution links, never browser claims about an answer. */
export const readPromptEvidence = async (deps: {
  workspaceId: WorkspaceId; rooms: RoomDirectory; executionStore: ExecutionStore;
}, roomId: string, raw: unknown): Promise<PresentationPromptEvidence> => {
  const input = presentationPromptEvidenceInputSchema.parse(raw)
  if (input.subject.workspaceId !== deps.workspaceId || input.subject.moduleId !== 'world') fail('prompt_evidence_subject_invalid', 'The prompt subject must be a World Resource in this Workspace')
  const room = deps.rooms.getRoom(roomId)
  if (room === undefined) return fail('room_not_found', 'The requested Room is unavailable')
  const scope = room.profile.scope
  if (scope.kind !== 'resource' || key(scope.resource) !== key(input.subject)) fail('prompt_evidence_scope_mismatch', 'This Room is not scoped to the requested World Resource')
  const messages = room.getRetainedMessages()
  const prompt = messages.find(message => message.id === input.messageId && message.type === 'chat'
    && message.presentationPrompt?.requestId === input.requestId && key(message.presentationPrompt.subject) === key(input.subject))
  const roomRef = { workspaceId: deps.workspaceId, moduleId: 'agents', type: 'agents.room', id: room.profile.id }
  if (prompt === undefined) return presentationPromptEvidenceSchema.parse({ requestId: input.requestId, messageId: input.messageId, room: roomRef, found: false, responses: [] })
  const responses = messages.flatMap(message => {
    if (!message.inReplyTo?.includes(prompt.id) || message.progress === true || !['chat', 'error'].includes(message.type) || message.generationTraceId === undefined) return []
    const turn = deps.executionStore.getTurn(room.profile.id, message.generationTraceId)
    if (turn === undefined || turn.agentId !== message.senderId || turn.messageId !== message.id) return []
    return [{ messageId: message.id, senderId: message.senderId, at: message.timestamp, kind: message.type,
      turnId: turn.id, executionStatus: turn.status, ...(turn.finishedAt === undefined ? {} : { finishedAt: turn.finishedAt }) }]
  })
  return presentationPromptEvidenceSchema.parse({ requestId: input.requestId, messageId: prompt.id, room: roomRef, found: true,
    submission: { messageId: prompt.id, senderId: prompt.senderId, ...(prompt.senderName === undefined ? {} : { senderName: prompt.senderName }), at: prompt.timestamp, source: prompt.presentationPrompt }, responses })
}

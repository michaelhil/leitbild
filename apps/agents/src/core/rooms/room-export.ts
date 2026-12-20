// ============================================================================
// Room export — structured conversation snapshot.
//
// Returns every message in a room with its full telemetry (tokens, provider,
// model, generationMs, etc.) in a deterministic JSON shape. Used by the
// Workspace-scoped Room export REST route.
//
// Deliberately minimal: messages are passed through unchanged. Any future
// fields added to Message flow into exports automatically.
// ============================================================================

import type { Message } from '../types/messaging.ts'
import type { Room } from '../types/room.ts'

export interface RoomExport {
  readonly roomId: string
  readonly roomName: string
  readonly exportedAt: number
  readonly messageCount: number
  readonly messages: ReadonlyArray<Message>
}

export const exportRoomConversation = (room: Room): RoomExport => {
  const messages = room.getRetainedMessages()
  return {
    roomId: room.profile.id,
    roomName: room.profile.name,
    exportedAt: Date.now(),
    messageCount: messages.length,
    messages,
  }
}

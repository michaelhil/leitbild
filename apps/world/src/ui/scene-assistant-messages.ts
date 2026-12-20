import {
  sceneAssistantOfferMessageSchema,
  sceneAssistantOpenMessageSchema,
  type SceneAssistantOpenMessage,
} from '@leitbild/contracts'
import { issueText } from './process-display/display-window-messages.ts'

// The scene's Assistant room is the Host's: it decides whether this scene offers
// one and which room serves it. The run page offers it only once the Host
// (this page's parent, same origin) says it may, and asks the Host to show it;
// it never opens or creates a room itself. The Host says so after the page's
// display window ready message and again on every change.

export type SceneAssistantOffer =
  | { readonly kind: 'offer'; readonly available: boolean }
  /** An offer of ours that must not be used; the reason is shown, never swallowed. */
  | { readonly kind: 'rejected'; readonly reason: string }

interface MessageLike {
  readonly origin: string
  readonly source: unknown
  readonly data: unknown
}

interface ExpectedSender {
  readonly origin: string
  readonly parent: unknown
}

/** The Host window this page asks, and the origin it must have. */
export interface SceneAssistantHost {
  readonly parent: { postMessage(message: unknown, targetOrigin: string): void }
  readonly origin: string
}

/** Null for messages that are not the Host's scene Assistant offer; they belong to someone else. */
export const readSceneAssistantOffer = (event: MessageLike, expected: ExpectedSender): SceneAssistantOffer | null => {
  if (event.origin !== expected.origin || event.source !== expected.parent) return null
  const data = event.data
  if (typeof data !== 'object' || data === null) return null
  if ((data as { readonly type?: unknown }).type !== 'leitbild:scene-assistant-offer') return null
  const parsed = sceneAssistantOfferMessageSchema.safeParse(data)
  if (!parsed.success) return { kind: 'rejected', reason: `Assistant offer is invalid: ${issueText(parsed.error.issues)}` }
  return { kind: 'offer', available: parsed.data.available }
}

/** The request for this page's scene, checked with the contract schema. */
export const sceneAssistantOpenMessage = (scene: { readonly workspaceId: string; readonly sceneId: string }): SceneAssistantOpenMessage =>
  sceneAssistantOpenMessageSchema.parse({
    type: 'leitbild:scene-assistant-open',
    scene: { workspaceId: scene.workspaceId, moduleId: 'world', type: 'world.scene', id: scene.sceneId },
  })

/** Asks the Host to show the Assistant room for this page's scene beside it. */
export const requestSceneAssistant = (
  scene: { readonly workspaceId: string; readonly sceneId: string },
  host: SceneAssistantHost,
): void => host.parent.postMessage(sceneAssistantOpenMessage(scene), host.origin)

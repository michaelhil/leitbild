import { z } from 'zod'
import { workspaceResourceReferenceSchema } from './resources.ts'

// Same-origin browser messages between the Host and the World page of the scene
// it shows, so that page may offer the scene's Assistant room beside it. The
// Host alone decides whether the scene has an Assistant and which room serves
// it; the World page only offers it once told so and asks for it. The types
// stay outside the embedded view window's `leitbild:view` prefix, whose relay
// refuses every member it does not know.

/** Host -> World page once it listens, and on every change: whether it may offer the scene's Assistant. */
export const sceneAssistantOfferMessageSchema = z.object({
  type: z.literal('leitbild:scene-assistant-offer'),
  available: z.boolean(),
}).strict()
export type SceneAssistantOfferMessage = z.infer<typeof sceneAssistantOfferMessageSchema>

/** World page -> Host: show the Assistant room for this scene beside it, as the Host's own launcher does. */
export const sceneAssistantOpenMessageSchema = z.object({
  type: z.literal('leitbild:scene-assistant-open'),
  scene: workspaceResourceReferenceSchema,
}).strict()
export type SceneAssistantOpenMessage = z.infer<typeof sceneAssistantOpenMessageSchema>

import { describe, expect, test } from 'bun:test'
import { sceneAssistantOfferMessageSchema, sceneAssistantOpenMessageSchema } from './scene-assistant.ts'

const workspaceId = '1e828b43-37fc-4437-aa70-302d7f442ceb'
const scene = { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-1' }

describe('Scene Assistant messages', () => {
  test('an offer says whether the World page may offer the scene\'s Assistant, and nothing else', () => {
    expect(sceneAssistantOfferMessageSchema.parse({ type: 'leitbild:scene-assistant-offer', available: true }).available).toBe(true)
    expect(sceneAssistantOfferMessageSchema.parse({ type: 'leitbild:scene-assistant-offer', available: false }).available).toBe(false)
    expect(sceneAssistantOfferMessageSchema.safeParse({ type: 'leitbild:scene-assistant-offer' }).success).toBe(false)
    expect(sceneAssistantOfferMessageSchema.safeParse({ type: 'leitbild:scene-assistant-offer', available: 'yes' }).success).toBe(false)
    expect(sceneAssistantOfferMessageSchema.safeParse({ type: 'leitbild:scene-assistant-offer', available: true, open: true }).success).toBe(false)
  })

  test('an open names the scene as a checked Workspace Resource', () => {
    expect(sceneAssistantOpenMessageSchema.safeParse({ type: 'leitbild:scene-assistant-open', scene }).success).toBe(true)
    expect(sceneAssistantOpenMessageSchema.safeParse({ type: 'leitbild:scene-assistant-open' }).success).toBe(false)
    expect(sceneAssistantOpenMessageSchema.safeParse({ type: 'leitbild:scene-assistant-open', scene: { ...scene, workspaceId: 'not-a-workspace' } }).success).toBe(false)
    expect(sceneAssistantOpenMessageSchema.safeParse({ type: 'leitbild:scene-assistant-open', scene: { ...scene, type: 'agents.room' } }).success).toBe(false)
    expect(sceneAssistantOpenMessageSchema.safeParse({ type: 'leitbild:scene-assistant-open', scene, room: 'room-1' }).success).toBe(false)
  })

  test('stay outside the embedded view window\'s message prefix', () => {
    expect(sceneAssistantOfferMessageSchema.shape.type.value.startsWith('leitbild:view')).toBe(false)
    expect(sceneAssistantOpenMessageSchema.shape.type.value.startsWith('leitbild:view')).toBe(false)
  })
})

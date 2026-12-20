import { describe, expect, test } from 'bun:test'
import {
  readSceneAssistantOffer,
  requestSceneAssistant,
  sceneAssistantOpenMessage,
} from '../src/ui/scene-assistant-messages.ts'

const workspaceId = '1e828b43-37fc-4437-aa70-302d7f442ceb'
const parent = { name: 'host' }
const expected = { origin: 'https://leitbild.test', parent }
const scene = { workspaceId, sceneId: 'scene-1' }

const fromHost = (data: unknown) => ({ origin: expected.origin, source: parent, data })

describe('Scene Assistant messages', () => {
  test('reads the Host\'s offer from the Host only', () => {
    expect(readSceneAssistantOffer(fromHost({ type: 'leitbild:scene-assistant-offer', available: true }), expected)).toEqual({ kind: 'offer', available: true })
    expect(readSceneAssistantOffer(fromHost({ type: 'leitbild:scene-assistant-offer', available: false }), expected)).toEqual({ kind: 'offer', available: false })
    expect(readSceneAssistantOffer({ ...fromHost({ type: 'leitbild:scene-assistant-offer', available: true }), origin: 'https://elsewhere.test' }, expected)).toBeNull()
    expect(readSceneAssistantOffer({ ...fromHost({ type: 'leitbild:scene-assistant-offer', available: true }), source: { name: 'agents frame' } }, expected)).toBeNull()
    expect(readSceneAssistantOffer(fromHost({ type: 'leitbild:views', views: [] }), expected)).toBeNull()
    expect(readSceneAssistantOffer(fromHost('leitbild:scene-assistant-offer'), expected)).toBeNull()
  })

  test('refuses an invalid offer, saying why', () => {
    expect(readSceneAssistantOffer(fromHost({ type: 'leitbild:scene-assistant-offer' }), expected))
      .toMatchObject({ kind: 'rejected', reason: expect.stringContaining('Assistant offer is invalid: available') })
    expect(readSceneAssistantOffer(fromHost({ type: 'leitbild:scene-assistant-offer', available: true, open: true }), expected))
      .toEqual({ kind: 'rejected', reason: 'Assistant offer is invalid: Unrecognized key: "open"' })
  })

  test('asks the Host, at its origin, for this page\'s scene', () => {
    const posted: Array<{ readonly message: unknown; readonly origin: string }> = []
    requestSceneAssistant(scene, { parent: { postMessage: (message, origin) => { posted.push({ message, origin }) } }, origin: expected.origin })
    expect(posted).toEqual([{
      message: { type: 'leitbild:scene-assistant-open', scene: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-1' } },
      origin: expected.origin,
    }])
  })

  test('never asks for a scene it cannot name', () => {
    expect(() => sceneAssistantOpenMessage({ workspaceId: 'not-a-workspace', sceneId: 'scene-1' })).toThrow()
    expect(() => sceneAssistantOpenMessage({ workspaceId, sceneId: '' })).toThrow()
  })
})

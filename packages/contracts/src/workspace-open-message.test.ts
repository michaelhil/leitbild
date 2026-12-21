import { describe, expect, test } from 'bun:test'
import { workspaceOpenMessageSchema } from './resources.ts'

describe('workspace open message', () => {
  test('accepts a scene page address', () => {
    expect(workspaceOpenMessageSchema.parse({ type: 'leitbild:workspace-open', address: '/?scene=supply-run&session=scene-1&planning=library' }).address)
      .toBe('/?scene=supply-run&session=scene-1&planning=library')
  })

  test('refuses other addresses, fragments and extra fields', () => {
    const refused = (data: unknown) => workspaceOpenMessageSchema.safeParse(data).success
    expect(refused({ type: 'leitbild:workspace-open', address: 'https://example.com/?scene=a' })).toBe(false)
    expect(refused({ type: 'leitbild:workspace-open', address: '/workspaces/ws-1?world=scene-1' })).toBe(false)
    expect(refused({ type: 'leitbild:workspace-open', address: '/?scene=a#edit=x' })).toBe(false)
    expect(refused({ type: 'leitbild:workspace-open', address: '/wiki' })).toBe(false)
    expect(refused({ type: 'leitbild:workspace-open', address: '/?scene=a', extra: true })).toBe(false)
  })
})

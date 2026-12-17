import { describe, expect, test } from 'bun:test'
import { relativeUiPathSchema } from './ui.ts'

const issueMessages = (value: string): ReadonlyArray<string> => {
  const result = relativeUiPathSchema.safeParse(value)
  return result.success ? [] : result.error.issues.map(issue => issue.message)
}

describe('relative UI path contract', () => {
  test.each([
    '/',
    '/workspaces/x/world/runs/r',
    '/workspaces/ws-1/world/scenarios/new?definition=exercise&revision=rev-1',
    '/workspaces/ws-1/agents?room=room-1',
    '/workspaces/a%20b/world/runs/r#timeline',
    // Both resolve on the Leitbild origin: a doubled slash after a segment, and an encoded backslash, which browsers keep encoded.
    '/..//evil.example',
    '/%5Cevil.example',
  ])('accepts %p', value => {
    expect(relativeUiPathSchema.parse(value)).toBe(value)
  })

  test.each([
    ['workspaces/x/world/runs/r', 'UI path must start with /'],
    ['//evil.example/x', 'UI path must not start with // or /\\'],
    ['//evil.example/x', 'UI path must stay on the Leitbild origin'],
    ['/\\evil.example', 'UI path must not start with // or /\\'],
    ['/\\evil.example', 'UI path must stay on the Leitbild origin'],
    ['/workspaces\\x', 'UI path must not contain a backslash'],
    ['\\\\evil.example/x', 'UI path must not contain a backslash'],
    ['/\t/evil.example', 'UI path must not contain ASCII control characters or whitespace'],
    ['/\t/evil.example', 'UI path must stay on the Leitbild origin'],
    ['/\n/evil.example', 'UI path must not contain ASCII control characters or whitespace'],
    ['/workspaces/x\r', 'UI path must not contain ASCII control characters or whitespace'],
    ['/workspaces/\u0000', 'UI path must not contain ASCII control characters or whitespace'],
    ['/workspaces/\u007f', 'UI path must not contain ASCII control characters or whitespace'],
    ['/workspaces/x y', 'UI path must not contain ASCII control characters or whitespace'],
    ['https://evil.example/x', 'UI path must not contain an origin'],
    ['https://evil.example/x', 'UI path must stay on the Leitbild origin'],
    ['/redirect?to=https://evil.example', 'UI path must not contain an origin'],
    ['javascript:alert(1)', 'UI path must stay on the Leitbild origin'],
  ])('rejects %p with %p', (value, message) => {
    expect(issueMessages(value)).toContain(message)
  })
})

import { expect, test } from 'bun:test'
import { acceptedWorkspaceOpen } from './workspace-open-message.ts'

const origin = 'https://leitbild.test'
const source = {} as Window
const current = { origin, source, scene: 'supply-run' }
const open = (address: string) => ({ type: 'leitbild:workspace-open', address })

test('the frame the Host shows may show another address of this scene page in place', () => {
  const address = '/?scene=supply-run&session=scene-1&planning=plan-1'
  expect(acceptedWorkspaceOpen({ origin, source, data: open(address) }, current)).toBe(address)
  // A scene id is compared as the query names it, decoded.
  expect(acceptedWorkspaceOpen({ origin, source, data: open('/?scene=a%2Fb&planning=library') }, { ...current, scene: 'a/b' })).toBe('/?scene=a%2Fb&planning=library')
})

test('another origin, another window or no shown frame is not taken', () => {
  const data = open('/?scene=supply-run&planning=library')
  expect(acceptedWorkspaceOpen({ origin: 'https://other.test', source, data }, current)).toBeNull()
  expect(acceptedWorkspaceOpen({ origin, source: {} as Window, data }, current)).toBeNull()
  expect(acceptedWorkspaceOpen({ origin, source: null, data }, current)).toBeNull()
  expect(acceptedWorkspaceOpen({ origin, source, data }, { ...current, source: null })).toBeNull()
})

test('another scene, an address that is not one, or another message is not taken', () => {
  for (const data of [
    open('/?scene=other&planning=library'),
    open('/?planning=library'),
    open('/workspaces/ws-1?planning=library'),
    open('https://leitbild.test/?scene=supply-run'),
    open('/?scene=supply-run#plan'),
    { ...open('/?scene=supply-run'), extra: true },
    { type: 'leitbild:resource-catalog-changed', address: '/?scene=supply-run' },
    null,
    'ping',
  ]) expect(acceptedWorkspaceOpen({ origin, source, data }, current)).toBeNull()
})

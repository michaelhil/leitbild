// Where the page opens, and whom it names, when its roles do not say.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { opensAround } from '../scenario/shown.ts'
import { mayChangeAll } from '../scenario/who.ts'

test('a role inside a component opens over it, as near as its nearest neighbour asks for', () => {
  const at = (name: string, lon: number, lat: number): [string, Held] => [name, { name, contains: [], where: { lon, lat } as never }]
  const loader = at('/loader', 11.4742, 59.00455), driver = at('/loader/driver', 11.4742, 59.00455)
  expect(opensAround('/loader/driver', new Map([loader, driver]))).toEqual({ lon: 11.4742, lat: 59.00455, up: 2400 })
  expect(opensAround('/loader/driver', new Map([loader, driver, at('/heap', 11.4747, 59.0044)]))!.up).toBeCloseTo(331, -1)
  expect(opensAround('/loader/driver', new Map([loader, at('/truck', 11.47422, 59.0045)]))!.up).toBe(200)
  expect(opensAround('/desk', new Map([loader]))).toBeUndefined()
})

test('the roles that may set the speed are named by their labels, as the scenario says them', () => {
  const desk: Definition = { form: 'definition/1', name: 'people/desk', means: 'A desk.', parameters: { label: { is: 'Desk', means: 'its name' } }, role: { changes: ['.'] } }
  const scenario: Definition = { form: 'definition/1', name: 'try', means: 'A try.', contains: {
    desk: { of: 'people/desk', role: { changes: ['exercise'] } }, leader: { of: 'people/desk', parameters: { label: 'Whoever leads' } }, engines: { of: 'people/desk' } } }
  const roles = [['/desk', 'person, ai'], ['/leader', 'person'], ['/engines', 'engine'], ['/ferry/bridge', 'person']].map(([name = '', forWhom = '']) => ({ name, of: 'people/desk#1', for: forWhom }))
  expect(mayChangeAll(scenario, roles, new Map([['people/desk#1', desk]]))).toEqual([{ name: '/leader', label: 'Whoever leads' }])
  expect(mayChangeAll(undefined, roles, new Map())).toEqual([])
})

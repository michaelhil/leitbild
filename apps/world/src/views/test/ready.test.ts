// Where the page opens, and whom it names, when its roles do not say.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { opensAround } from '../scenario/shown.ts'
import { type Role, holdersOf } from '../scenario/holders.ts'
import { letsItPass, maySetSpeed } from '../scenario/who.ts'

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
  expect(maySetSpeed(scenario, roles, new Map([['people/desk#1', desk]]))).toEqual([{ name: '/leader', label: 'Whoever leads' }])
  expect(maySetSpeed(undefined, roles, new Map())).toEqual([])
})

test('where the time stands, the page says which role lets it pass, and that it can be taken where it is free', () => {
  const desk: Definition = { form: 'definition/1', name: 'people/desk', means: 'A desk.', role: { requests: ['.'], changes: ['.'] } }, definitions = new Map([['people/desk#1', desk]])
  const says = (requests: string[]): Definition => ({ form: 'definition/1', name: 'try', means: 'A try.', contains: {
    desk: { of: 'people/desk', role: { requests, changes: [] } }, leader: { of: 'people/desk', role: { requests: ['plant'], changes: [] } }, instructor: { of: 'people/desk' },
    plant: { of: 'try/plant' }, moments: { of: 'tools/moments', contains: { speed: { of: 'tools/moments/speed#1' } } } } })
  const role = (name: string, may = true): Role => ({ name, of: 'people/desk#1', for: 'person', most: 1, may }), roles = [role('/desk', false), role('/leader'), role('/instructor')]
  const held = (...by: string[]) => (name: string) => holdersOf(name, new Map(by.length === 0 ? [] : [['/instructor', { name: '/instructor', contains: [], role: { 'taken by': by } } as unknown as Held]]), [])
  const who = maySetSpeed(says(['plant']), roles, definitions)
  expect(who.map(({ name }) => name)).toEqual(['/instructor'])
  expect(letsItPass(who, roles, held())).toBe('The time stands. /instructor lets it pass: you can take that role under Roles.')
  // Held by another: seen so by a role of this agent, or full in the list.
  expect(letsItPass(who, roles, held('person two'))).toBe('The time stands. /instructor lets it pass.')
  expect(letsItPass(who, [role('/desk'), role('/instructor', false)], held())).toBe('The time stands. /instructor lets it pass.')
  // A desk that sets the speed from the component for it can as well, and one that requests of the moments as a whole.
  for (const place of ['moments/speed', 'moments']) {
    const both = maySetSpeed(says([place]), roles, definitions)
    expect(both.map(({ name }) => name)).toEqual(['/desk', '/instructor'])
    expect(letsItPass(both, roles, held())).toBe('The time stands. /desk or /instructor lets it pass: you can take /instructor under Roles.')
  }
  expect(letsItPass([], roles, held())).toBeUndefined()
})

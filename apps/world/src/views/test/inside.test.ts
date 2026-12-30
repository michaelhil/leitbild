// Where the page of a session offers the picture from inside a vehicle, with the definitions that the engines have.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { insideFrom, insideOf, seatIn } from '../scenario/inside.ts'
import ferry from '../../engines/sea/definitions/sea/car-ferry.json' with { type: 'json' }
import train from '../../engines/rail/definitions/rail/train.json' with { type: 'json' }
import cab from '../../engines/rail/definitions/rail/cab.json' with { type: 'json' }
import seat from '../../engines/rail/definitions/rail/seat.json' with { type: 'json' }
import driver from '../../engines/quarry/definitions/quarry/driver.json' with { type: 'json' }
import supervisor from '../../engines/quarry/definitions/quarry/supervisor.json' with { type: 'json' }
import truck from '../../engines/quarry/definitions/quarry/tipper-truck.json' with { type: 'json' }
import quarry from '../../scenarios/halden-quarry.json' with { type: 'json' }
import battery from '../../engines/lead-plant/definitions/lead-plant/part/battery.json' with { type: 'json' }

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const definitions = new Map([ferry, train, battery, cab, seat, driver, supervisor, truck].map(each => [each.name, each as unknown as Definition]))
const held = (name: string, of: string, at?: object): Held => ({ name, of, contains: [], variables: at === undefined ? {} : { at } }) as unknown as Held
const at = { lon: 10.5, lat: 59.4 }
const all = new Map([held('/ferry', 'sea/car-ferry', at), held('/train-1', 'rail/train', at), held('/train-2', 'rail/train'), held('/battery', 'lead-plant/part/battery', at), held('/desk', 'sea/desk')].map(each => [each.name, each]))

test('from a seat this agent has in a vehicle it looks out of it, and else goes along with it', () => {
  expect(insideOf('/train-1', ['/desk', '/train-1/cab'], '/desk', all, definitions)).toEqual({ words: 'From the cab', from: { role: '/train-1/cab' } })
  expect(insideOf('/ferry', ['/desk'], '/desk', all, definitions)).toEqual({ words: 'Ride along', from: { role: '/desk', component: '/ferry' } })
  expect(insideFrom('/ferry/bridge', all, definitions)).toEqual({ words: 'From the bridge', from: { role: '/ferry/bridge' } })
})

test('nothing is offered at what does not move about, is nowhere yet or is not seen, nor from a role that is no seat', () => {
  for (const name of ['/battery', '/train-2', '/desk', '/gone', '/']) expect(insideOf(name, ['/desk'], '/desk', all, definitions)).toBeUndefined()
  expect(['/desk', '/train-2/cab'].map(role => insideFrom(role, all, definitions))).toEqual([undefined, undefined])
})

test('a seat that is not taken yet is driven where it may request of the vehicle, and else ridden in; one that is no seat has no such button', () => {
  const says = (name: string, of: string, seen = all) => seatIn({ name, of }, seen, definitions)
  expect([says('/train-1/cab', 'rail/cab'), says('/train-1/seat', 'rail/seat')]).toEqual(['Drive it', 'Ride in it'])
  // Before the role is taken what it is in may not be seen: its own eye says that it goes along with that.
  expect([says('/truck/driver', 'quarry/driver', new Map()), says('/train-1/cab', 'rail/cab', new Map())]).toEqual(['Drive it', undefined])
  // Nowhere yet, nothing that moves about, in nothing, and of a definition that has not come.
  expect([says('/train-2/cab', 'rail/cab'), says('/battery/cab', 'rail/cab'), says('/driver', 'quarry/driver'), says('/train-1/cab', 'rail/unknown')]).toEqual([undefined, undefined, undefined, undefined])
})

test('a role that opens over a place looks down from the air: not from as high as a map opens, nor where nothing moves; one that says which way to look stands there', () => {
  const its = truck.name, over = (opens: object | null, more = [held('/truck', its, at)]) => insideFrom('/supervisor', new Map([{ ...held('/supervisor', 'quarry/supervisor'), parameters: opens === null ? {} : { opens } } as unknown as Held, ...more].map(each => [each.name, each])), definitions)
  expect(over({ ...at, up: 110 })).toEqual({ words: 'From the air', from: { role: '/supervisor' } })
  for (const opens of [null, at, { ...at, up: 10_000 }]) expect(over(opens)).toBeUndefined()
  expect(over({ ...at, up: 1.7, turn: 219 })).toEqual({ words: 'From where you stand', from: { role: '/supervisor' } })
  expect(over({ ...at, up: 110 }, [])).toBeUndefined()
})

test('from the air the supervisor of the quarry sees loader, truck, heap and tipping place, on the map and in the picture, also where that is no wider than high', () => {
  const { supervisor: { parameters: { opens } }, loader, truck, heap, task } = quarry.contains, rad = Math.PI / 180, cos = Math.cos(opens.lat * rad)
  // How far from its place each reaches, m: the machines are long, the heap is wide, and near the tipping place is within 12 m.
  for (const [{ at: { lon, lat } }, wide] of [[loader, 9], [truck, 9], [heap, 20], [task, 12]] as const) {
    const east = Math.abs(lon - opens.lon) * 111_195 * cos + wide, north = Math.abs(lat - opens.lat) * 111_195 + wide
    // The map is as high as two thirds of `up`; a tenth of that is left round them.
    expect(Math.max(east, north)).toBeLessThan(0.9 * opens.up / 3)
    // The picture is taken from as far to the south as up, looks down at half a right angle and is 48 degrees high; a third of it is left.
    const far = (2 * opens.up - north) / Math.SQRT2
    expect(Math.max(east, north / Math.SQRT2) / far).toBeLessThan(0.67 * Math.tan(24 * rad))
  }
})

test('the role that is held has the button before "Leave", and no other has it', async () => {
  const { default: Roles } = await import('../scenario/Roles.svelte') as { default: Parameters<typeof render>[0] }
  const roles = ['/train-1/cab', '/desk', '/ferry/bridge'].map(name => ({ name, of: 'x', for: 'person', most: 1, may: true })), does = async () => undefined
  const drawn = (more: object) => [...render(Roles, { props: { roles, has: (role: string) => role !== '/ferry/bridge', definitions, take: does, leave: does, ...more } as never }).body.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(([, says]) => says)
  expect(drawn({ ride: (role: string) => insideFrom(role, all, definitions), inside: () => undefined })).toEqual(['From the cab', 'Leave', 'Leave', 'Take'])
  expect(drawn({})).toEqual(['Leave', 'Leave', 'Take'])
  // A seat with room for this agent has its button before "Take"; one it has, or one that is full, has none.
  const drives = { seat: () => 'Drive it', drive: does }
  expect(drawn(drives)).toEqual(['Leave', 'Leave', 'Drive it', 'Take'])
  expect(drawn({ ...drives, roles: roles.map(role => ({ ...role, may: false })) })).toEqual(['Leave', 'Leave'])
  expect(drawn({ seat: () => undefined, drive: does })).toEqual(['Leave', 'Leave', 'Take'])
})

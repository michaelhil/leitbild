// Where the page of a session offers the picture from inside a vehicle, with the definitions that the engines have.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { insideFrom, insideOf } from '../scenario/inside.ts'
import ferry from '../../engines/sea/definitions/sea/car-ferry.json' with { type: 'json' }
import train from '../../engines/rail/definitions/rail/train.json' with { type: 'json' }
import battery from '../../engines/lead-plant/definitions/lead-plant/part/battery.json' with { type: 'json' }

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const definitions = new Map([ferry, train, battery].map(each => [each.name, each as unknown as Definition]))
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

test('the role that is held has the button before "Leave", and no other has it', async () => {
  const { default: Roles } = await import('../scenario/Roles.svelte') as { default: Parameters<typeof render>[0] }
  const roles = ['/train-1/cab', '/desk', '/ferry/bridge'].map(name => ({ name, of: 'x', for: 'person', most: 1, may: true })), does = async () => undefined
  const drawn = (more: object) => [...render(Roles, { props: { roles, has: (role: string) => role !== '/ferry/bridge', definitions, take: does, leave: does, ...more } as never }).body.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(([, says]) => says)
  expect(drawn({ ride: (role: string) => insideFrom(role, all, definitions), inside: () => undefined })).toEqual(['From the cab', 'Leave', 'Leave', 'Take'])
  expect(drawn({})).toEqual(['Leave', 'Leave', 'Take'])
})

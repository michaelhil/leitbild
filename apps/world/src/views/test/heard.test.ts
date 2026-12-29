// What is heard near by: by whom, when, and what the switch says.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import train from '../../engines/rail/definitions/rail/train.json' with { type: 'json' }
import loader from '../../engines/quarry/definitions/quarry/wheel-loader.json' with { type: 'json' }
import { otherViews } from '../visuals.ts'
import { audible, soundedSince, switchSays } from '../scenario/heard.ts'

const definitions = new Map<string, Definition>([['rail/train#1', train as unknown as Definition], ['people/looks-on#1', { form: 'definition/1', name: 'people/looks-on', means: 'Looks on.' }]])
/** A train where it is now, with a cab in it; people on a platform, 200 m and 20 km from it; and a desk that is nowhere, in a scenario whose ground lies at the train. */
const seen = (horn: number, trainAt: { lon: number; lat: number } = { lon: 11.24, lat: 59.16 }): ReadonlyMap<string, Held> => new Map<string, Held>([
  ['/', { name: '/', at: { lon: 11.24, lat: 59.16 }, where: { lon: 11.24, lat: 59.16 }, contains: [] }],
  ['/train', { name: '/train', of: 'rail/train#1', variables: { horn, at: trainAt }, contains: ['/train/cab'] }], ['/train/cab', { name: '/train/cab', contains: [] }],
  ['/near', { name: '/near', of: 'people/looks-on#1', at: { lon: 11.2435, lat: 59.16 }, where: { lon: 11.2435, lat: 59.16 }, contains: [] }],
  ['/far', { name: '/far', of: 'people/looks-on#1', at: { lon: 11.24, lat: 59.34 }, where: { lon: 11.24, lat: 59.34 }, contains: [] }],
  ['/desk', { name: '/desk', where: { lon: 11.24, lat: 59.16 }, contains: [] }],
] as unknown as [string, Held][])
const hears = (role: string, all = seen(0)): boolean => audible([{ from: role }], all, definitions).length > 0

test('a horn is heard in the train and by whoever the scenario puts near it, and not by one far off or by a desk that is nowhere', () => {
  expect(['/train/cab', '/near', '/far', '/desk'].map(role => hears(role))).toEqual([true, true, false, false])
  // The train goes on: who stood near it is now far from it.
  expect(['/train/cab', '/near'].map(role => hears(role, seen(0, { lon: 11.24, lat: 59.34 })))).toEqual([true, false])
})
test('it is heard each time it sounds, and not for what was before or was undone', () => {
  const now = (horn: number) => audible([{ from: '/near' }], seen(horn), definitions), had = (horn: number) => new Map([['/train', horn]])
  expect(soundedSince(new Map(), now(3))).toEqual([])
  expect(soundedSince(had(3), now(3))).toEqual([])
  expect(soundedSince(had(3), now(4))).toMatchObject([{ label: 'Horn', hertz: [370, 660] }])
  expect(soundedSince(had(4), now(1))).toEqual([])
})
test('the switch says what it is for, and is there only where something can be heard', () => {
  const near = audible([{ from: '/near' }], seen(0), definitions)
  expect([switchSays(false, []), switchSays(true, []), switchSays(false, near), switchSays(true, near)]).toEqual([undefined, 'Alarm sound', 'Sound of the horn', 'Alarm sound and horn'])
})
test('a machine that sounds all the time is not sounded here, nor has a switch, also where its horn counts up', () => {
  const its = new Map([['quarry/wheel-loader#1', loader as unknown as Definition]]), all = (horn: number) => new Map([['/loader', { name: '/loader', of: 'quarry/wheel-loader#1', variables: { horn, at: { lon: 11.24, lat: 59.16 } }, contains: ['/loader/driver'] }]]) as unknown as ReadonlyMap<string, Held>
  for (const horn of [0, 1]) expect(audible([{ from: '/loader/driver' }], all(horn), its)).toEqual([])
  expect(otherViews(loader as unknown as Definition)).toEqual(['3d'])
})
test('a sound is no view that is opened', () => { expect(otherViews(train as unknown as Definition)).toEqual(['3d']) })

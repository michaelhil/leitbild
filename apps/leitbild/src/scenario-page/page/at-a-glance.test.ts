// The tags and the pictures on the list: they are of scenarios there are, and the pictures of all together stay small.
import { expect, test } from 'bun:test'
import { statSync } from 'node:fs'
import written from './at-a-glance.json' with { type: 'json' }
import { tagsIn, tagsOf, withTag } from './at-a-glance.ts'

const namesIn = async (folder: string, ending: string): Promise<string[]> => (await Array.fromAsync(new Bun.Glob(`*${ending}`).scan({ cwd: Bun.fileURLToPath(new URL(folder, import.meta.url)) }))).map(name => name.slice(0, -ending.length)).sort()
/** Bytes: one picture, and all of them together. The list fetches a picture when it comes near the window. */
const ONE = 60_000, ALL = 800_000

test('every scenario that comes with the site has a tag, and no tag is of one that is gone', async () => {
  expect(Object.keys(written).sort()).toEqual(await namesIn('../../../../world/src/scenarios/', '.json'))
  for (const [name, { tags }] of Object.entries(written)) expect([name, tags.length > 0 && new Set(tags).size === tags.length]).toEqual([name, true])
})

test('every picture is of a scenario, and all together they stay under what is written here', async () => {
  const pictures = await namesIn('./pictures/', '.webp'), sizes = pictures.map(name => statSync(new URL(`./pictures/${name}.webp`, import.meta.url)).size)
  expect(pictures.filter(name => !Object.hasOwn(written, name))).toEqual([])
  expect(sizes.filter(size => size > ONE)).toEqual([])
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(ALL)
})

test('the tag that most have comes first, one chosen leaves those that have it, and one that somebody wrote has none', () => {
  const some = ['two-trains-one-track', 'halden-quarry', 'nordic-frequency-event', 'agent/one/mine'].map(name => ({ name }))
  expect(tagsIn(some)).toEqual(['Driving', 'Power grid', 'Railway'])
  expect(withTag(some, 'Driving').map(({ name }) => name)).toEqual(['two-trains-one-track', 'halden-quarry'])
  expect([withTag(some, undefined).length, tagsOf('agent/one/mine'), tagsOf('toString')]).toEqual([4, [], []])
})

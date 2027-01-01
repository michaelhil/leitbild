// The page of the limits: the server's and the Host's in one table, by who can change them, each in words.
import { expect, test } from 'bun:test'
import type { ListedLimit } from '@leitbild/scenario'
import { agoInWords, bytesInWords, secondsInWords } from './in-words.ts'
import { byWhom, limitsOfHost, moreInWords, unitInWords, valueInWords } from './limits.ts'
import { listIn } from './messages.ts'

const limit = (name: string, by: ListedLimit['changed by'], more: Partial<ListedLimit> = {}): ListedLimit => ({ name, is: 5, in: 'each', means: `How many ${name}.`, 'changed by': by, ...more })

test('they stand by who can change them, whoever told them, and a group with none is left out', () => {
  const groups = byWhom([limit('a', 'the program'), limit('b', 'whoever runs the server'), limit('c', 'the program')])
  expect(groups.map(({ limits }) => limits.map(({ name }) => name))).toEqual([['b'], ['a', 'c']])
  expect(byWhom([limit('a', 'a scenario'), limit('b', 'the program'), limit('c', 'whoever runs the server')]).flatMap(({ limits }) => limits)).toHaveLength(3)
})

test('a limit is told in units that a person reads, and one that is switched off says so', () => {
  const said = (is: ListedLimit['is'], unit: ListedLimit['in']): string => valueInWords({ is, in: unit })
  expect([said('off', 'bytes'), said(604_800, 'seconds'), said(5, 'each'), said(60, 'times'), said(1, 'times')]).toEqual(['switched off', '7 days', '5', '60 times', '1 time'])
  // How a thousand is written, and a part of one, is whoever reads' own.
  expect(said(10_000, 'signs')).toMatch(/^10\D?000 characters$/)
  expect(said(1_200_000_000, 'bytes')).toMatch(/^1[.,]2 GB$/)
})

test('one that is set here says what the program has, and one that holds later says so', () => {
  expect(moreInWords(limit('a', 'the program'))).toEqual([])
  expect(moreInWords(limit('a', 'whoever runs the server', { in: 'seconds', 'as built': 86_400, 'next start': 'off' }))).toEqual(['switched off once the server has started again', 'set here; the program has 1 day'])
  expect((['each', 'signs', 'bytes', 'seconds'] as const).map(unit => unitInWords({ in: unit }))).toEqual(['', 'characters', 'bytes', 'seconds'])
})

test('a length of time is told exactly, a size with one place behind the point, and how long ago roughly', () => {
  expect([1, 30, 60, 90, 3600, 86_400, 90 * 86_400].map(secondsInWords)).toEqual(['1 second', '30 seconds', '1 minute', '90 seconds', '1 hour', '1 day', '90 days'])
  expect([0, 1, 999, 2_000, 999_960, 2_000_000_000].map(bytesInWords)).toEqual(['0 bytes', '1 byte', '999 bytes', '2 kB', '1 MB', '2 GB'])
  const now = Date.UTC(2026, 11, 31, 12), ago = (seconds: number): string => agoInWords(new Date(now - seconds * 1000).toISOString(), now)
  expect([-30, 5, 60, 3 * 3600 + 5, 86_400, 9.9 * 86_400].map(ago)).toEqual(['just now', 'just now', '1 minute ago', '3 hours ago', '1 day ago', '9 days ago'])
})

test("the Host's are asked where an agent is let in, and what does not come is said", async () => {
  const asked: string[] = [], told = [limit('a', 'the program')]
  const came = await limitsOfHost(async address => { asked.push(address); return Response.json(told) }, '/letting-in')
  expect([asked, listIn<ListedLimit>(came)]).toEqual([['/letting-in/limits'], told])
  for (const ask of [async () => { throw new Error('away') }, async () => new Response('none', { status: 404 }), async () => new Response('no JSON'), async () => Response.json({ done: false })])
    expect(await limitsOfHost(ask, '/letting-in')).toMatchObject({ done: false, because: 'server' })
})

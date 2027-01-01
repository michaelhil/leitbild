// A start from the page of a scenario: said while it is under way, and never sent twice; a refusal stands where it was pressed.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Answer } from '@leitbild/scenario'
import { STARTING, oneStartAtOnce } from '@leitbild/view'
import { createMessages, saidBy } from './messages.ts'
import type { Role } from './scenarios.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

/** The messages of the page, over a server that answers a start only when it is told what. */
const held = () => {
  const waits: ((answer: Answer) => void)[] = [], told: boolean[] = []
  const messages = createMessages(() => new Promise<string>(done => { waits.push(answer => done(JSON.stringify(answer))) }))
  const starts = oneStartAtOnce(underWay => { told.push(underWay) })
  return { waits, told, starts, start: () => starts.start(() => messages.send({ do: 'start', scenario: 'region' })) }
}
const REFUSED: Answer = { done: false, why: 'All places on this server are taken.', instead: 'Try again later.', because: 'limit' }

test('a second press while a start is under way sends nothing', async () => {
  const { waits, told, start } = held(), first = start()
  expect(told).toEqual([true])
  expect(await start()).toBeUndefined()
  expect(waits).toHaveLength(1)
  waits[0]!({ done: true, session: 'try-1' })
  expect(await first).toMatchObject({ done: true, session: 'try-1' })
  // The page is on its way to the session: its buttons do not come back before it is gone.
  expect([told, await start(), waits.length]).toEqual([[true], undefined, 1])
})

test('a refusal is said in its own words, and then a start can be tried again', async () => {
  const { waits, told, start } = held(), first = start()
  waits[0]!(REFUSED)
  expect(saidBy((await first)!)).toBe('All places on this server are taken. Try again later.')
  expect(told).toEqual([true, false])
  void start()
  expect([told, waits.length]).toEqual([[true, false, true], 2])
})

test('a page that a way back shows as it was left can start again; one that is only loaded changes nothing', async () => {
  const { waits, told, starts, start } = held(), first = start()
  waits[0]!({ done: true, session: 'try-1' })
  await first
  starts.shownAgain({ persisted: false })
  expect(told).toEqual([true])
  starts.shownAgain({ persisted: true })
  expect(told).toEqual([true, false])
  void start()
  expect(waits).toHaveLength(2)
})

test('the page says how long it can take', () => expect(STARTING).toBe('Starting. This can take some seconds.'))

test('a refusal stands at the role that was pressed, however many roles follow, and once', async () => {
  const { default: StartFrom } = await import('./StartFrom.svelte') as { default: Parameters<typeof render>[0] }
  const roles = ['/first', '/second', '/last'].map(name => ({ name, means: `It is ${name}.`, for: ['person'] }) as Role), refused = saidBy(REFUSED)
  const LIMITS = '>All limits</a>'
  const drawn = (more: object): string => render(StartFrom, { props: { roles, starting: false, pressed: undefined, refused: undefined, start: () => undefined, ...more } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
  const at = (html: string, words: string): (string | undefined)[] => html.split('<li').slice(1).filter(each => each.includes(words)).map(each => /<b>([^<]+)</.exec(each)?.[1])
  expect(drawn({})).not.toContain('role="alert"')
  for (const pressed of ['/first', '/last']) {
    expect(at(drawn({ pressed, starting: true }), STARTING)).toEqual([pressed])
    const html = drawn({ pressed, refused: REFUSED })
    expect(at(html, refused)).toEqual([pressed])
    // A limit stands in the way: the way to all limits stands beside it, and beside no other refusal.
    expect(at(html, LIMITS)).toEqual([pressed])
    expect(drawn({ pressed, refused: { ...REFUSED, because: 'server' } })).not.toContain(LIMITS)
    expect(html.split('role="alert"')).toHaveLength(2)
  }
  // While it is tried again it is said that it starts, and no longer that it was refused.
  expect(drawn({ pressed: '/first', refused: REFUSED, starting: true })).not.toContain(refused)
  // With no role for a person there is one start, and the refusal stands below it.
  const alone = drawn({ roles: [{ ...roles[0]!, for: ['engine'] }], refused: REFUSED })
  expect(alone.indexOf(refused)).toBeGreaterThan(alone.indexOf('>Start<'))
})

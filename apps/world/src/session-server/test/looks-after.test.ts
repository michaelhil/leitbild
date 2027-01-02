// Whoever looks after the server: they are shown all that lies on it with nothing of what is in it, clear it away and bring it back, and set its limits.

import { afterEach, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { type Answer, type Data, type ListedBin, type ListedLimit, type ListedOwn, type Named, type Proven, checkAnswer } from '@leitbild/scenario'
import { type Running, ada, one, start, temporary, two } from './room.ts'

const ends: (() => Promise<unknown>)[] = []
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end() })
const server = async (limits = {}): Promise<Running & { readonly folder: string }> => {
  const place = await temporary(), running = await start(place.folder, limits)
  ends.push(place.clean, running.close)
  return { ...running, folder: place.folder }
}
const looksAfter: Proven = { name: 'eva', sort: 'person', administers: 'always' }, forATime: Proven = { name: 'tom', sort: 'person', administers: 'for a time' }, eva: Proven = { name: 'eva', sort: 'person' }
const done = (answer: Answer): Extract<Answer, { done: true }> => { expect(answer).toMatchObject({ done: true }); expect(checkAnswer(answer).faults).toBeUndefined(); return answer as Extract<Answer, { done: true }> }
const refused = (answer: Answer, because: string, why: string): void => { expect(answer).toMatchObject({ done: false, because }); expect(answer.done ? '' : answer.why).toContain(why) }
const begun = async (on: Running, who = one): Promise<string> => done(await on.send(who, { do: 'start', scenario: 'try/room' })).session!
const take = (session: string): Named<Data> => ({ do: 'request', session, component: '/desk', action: 'take' })
const bin = (action: string, name: string): Named<Data> => ({ do: 'request', name, action })
const EVERYTHING = { do: 'look', all: 'everything' }
type Entries = readonly (ListedOwn & ListedBin)[]
const byWhose = (all: Entries): Entries => [...all].sort((a, b) => a.whose!.person.localeCompare(b.whose!.person) || Number(b.name.startsWith('agent/')) - Number(a.name.startsWith('agent/')))
const all = async (on: Running, who = looksAfter): Promise<Entries> => byWhose(done(await on.send(who, EVERYTHING)).seen as unknown as Entries)
const limit = async (on: Running, name: string): Promise<ListedLimit> => (done(await on.send(one, { do: 'look', all: 'limits' })).seen as unknown as readonly ListedLimit[]).find(each => each.name === name)!
const sets = (said: Named<Data>, more: Named<Data> = {}): Named<Data> => ({ do: 'request', name: 'limits', action: 'set', with: said, ...more })

test('everything on the server is shown to whoever looks after it, whosever it is, with nothing of what is in it', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send({ name: 'two', sort: 'person', called: 'Kari' }, take(session)))
  for (const [means, begun] of [['A secret plan.', {}], ['A secret plan, again.', { 'begun from': 1 }]] as const) done(await on.send(two, { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: 'agent/two/plan', means, ...begun } }))
  const answer = done(await on.send(looksAfter, EVERYTHING))
  // By name, and that of a session is made of chance.
  expect(byWhose(answer.seen as unknown as Entries)).toMatchObject([
    { name: session, scenario: 'try/room', is: 'running', others: 1, whose: { person: 'one' } },
    { name: 'agent/two/plan#2', numbers: 2, whose: { person: 'two' }, bytes: expect.any(Number) },
  ])
  expect(answer.tells).toEqual({ running: 1, resting: 0, 'in the bin': 0, groups: 0, 'cannot be read': 0, 'kept and skipped': 0, 'memory in use': expect.any(Number) })
  for (const word of ['secret', '/desk', 'Kari']) expect(JSON.stringify(answer)).not.toContain(word)
  // Nobody else sees it: not the same person where the proof does not say it, and no AI.
  for (const who of [one, eva, ada]) refused(await on.send(who, EVERYTHING), 'role', 'You do not look after this server')
  // It lets them into nothing.
  done(await on.send(one, { do: 'request', name: `session/${session}`, action: 'let out', with: { who: 'everybody' } }))
  refused(await on.send(looksAfter, take(session)), 'role', 'not open to everybody')
})

test('they lay what is of others in the bin, and only they bring a session back from there', async () => {
  const on = await server(), session = await begun(on), named = `session/${session}`
  done(await on.send(two, take(session)))
  refused(await on.send(eva, bin('take out', named)), 'role', 'in charge')
  expect(done(await on.send(forATime, bin('take out', named))).told).toContain('two has a role in it')
  expect(await all(on)).toMatchObject([{ name: named, by: 'administrator', whose: { person: 'one' } }])
  // Whoever is in charge sees where it lies and by whom, and cannot bring it back.
  expect(done(await on.send(one, { do: 'look', all: 'bin' })).seen).toMatchObject([{ name: named, by: 'administrator' }])
  refused(await on.send(one, bin('bring back', named)), 'role', 'looks after this server')
  refused(await on.send(two, bin('bring back', named)), 'name', 'There is no session')
  // For a time nothing is ended for good.
  refused(await on.send(forATime, bin('end', named)), 'role', 'for a time')
  done(await on.send(forATime, bin('bring back', named)))
  done(await on.send(two, { do: 'look', session, from: '/desk', component: '/lamp' }))
  done(await on.send(looksAfter, bin('take out', named))), done(await on.send(looksAfter, bin('end', named)))
  expect(await all(on)).toEqual([])
  expect(on.told.filter(words => words.includes('who looks after this server'))).toHaveLength(3)
  // What is their own they lay there as anybody does.
  const own = `session/${await begun(on, looksAfter)}`
  done(await on.send(looksAfter, bin('take out', own)))
  done(await on.send(eva, bin('bring back', own)))
})

test('what somebody is called goes from a session with them, also where it was written there', async () => {
  const on = await server(), session = await begun(on), rights = { do: 'look', name: `session/${session}`, rights: true }, file = async (): Promise<string> => JSON.stringify(on.rights.of(`session/${session}`))
  done(await on.send({ name: 'two', sort: 'person', called: 'Kari' }, take(session)))
  done(await on.send(one, { do: 'request', name: `session/${session}`, action: 'let in', with: { who: 'person two', may: 'change' } }))
  expect(await file()).toContain('Kari')
  done(await on.send({ name: 'two', sort: 'person', called: 'Ola' }, rights))
  await on.send(one, rights)
  await Bun.sleep(50)
  expect(await file()).toContain('Ola')
  done(await on.send({ name: 'two', sort: 'person', called: '' }, rights))
  await Bun.sleep(50)
  expect(await file()).not.toMatch(/Ola|Kari|called/)
  expect(await file()).toContain('person two')
})

test('what somebody kept goes with all its numbers, and both bring it back', async () => {
  const on = await server(), session = await begun(on), name = 'agent/one/plan'
  done(await on.send(one, take(session)))
  for (const [means, begun] of [['One.', {}], ['Two.', { 'begun from': 1 }]] as const) done(await on.send(one, { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: name, means, ...begun } }))
  refused(await on.send(two, bin('take out', name)), 'name', 'that is yours to take away')
  done(await on.send(forATime, bin('take out', name)))
  expect(await all(on)).toMatchObject([{ name, numbers: 2, whose: { person: 'one' }, since: expect.any(String) }, { name: session }])
  done(await on.send(looksAfter, bin('bring back', name)))
  expect(await all(on)).toMatchObject([{ name: `${name}#2`, numbers: 2 }, { name: session }])
  done(await on.send(looksAfter, bin('take out', name))), done(await on.send(one, bin('bring back', name)))
  expect(await all(on)).toHaveLength(2)
})

test('a limit that is set holds at once and after the next start, and goes back to what the program has', async () => {
  const on = await server(), file = join(on.folder, 'data/limits.json')
  for (const [who, why] of [[one, 'set by whoever looks after'], [ada, 'set by whoever looks after'], [forATime, 'for a time']] as const) refused(await on.send(who, sets({ sessions: 1 })), 'role', why)
  done(await on.send(looksAfter, sets({ sessions: 1 }, { tried: true })))
  expect([existsSync(file), (await limit(on, 'sessions')).is]).toEqual([false, (await limit(on, 'sessions')).is])
  const built = (await limit(on, 'sessions')).is
  expect(done(await on.send(looksAfter, sets({ sessions: 1 }))).told).toBe('It holds now.')
  expect(await limit(on, 'sessions')).toMatchObject({ is: 1, 'as built': built, holds: 'at once' })
  await begun(on)
  refused(await on.send(two, { do: 'start', scenario: 'try/room' }), 'limit', '1 run or rest')
  // What is read once, when the server starts, is told with both numbers.
  expect(done(await on.send(looksAfter, sets({ engineHas: 8, binsFor: 'off' }))).told).toContain('the list of limits says')
  expect(await limit(on, 'engineHas')).toMatchObject({ 'next start': 8, holds: 'once the server has started again' })
  expect(await limit(on, 'binsFor')).toMatchObject({ is: 'off' })
  expect(await Bun.file(file).json()).toEqual({ sessions: 1, engineHas: 8, binsFor: null })
  // What is wrong is refused with why, and changes nothing.
  for (const [said, why] of [[{ nothing: 5 }, 'no limit that is set here'], [{ empty: 5 }, 'no limit that is set here'], [{ sessions: 2.5 }, 'whole ones'], [{ engineHas: 'off' }, 'is not switched off'], [{ lines: 'off' }, 'without end']] as const)
    refused(await on.send(looksAfter, sets(said)), 'limit', why)
  refused(await on.send(looksAfter, sets({ sessions: 0 })), 'message', 'above 0')
  done(await on.send(looksAfter, sets({ sessions: 'as built', engineHas: 'as built', binsFor: 'as built' })))
  expect([existsSync(file), await limit(on, 'sessions')]).toEqual([false, expect.not.objectContaining({ 'as built': expect.anything() })])
  await begun(on, two)
})

test('a limit of a session holds for those that start from then on', async () => {
  const on = await server(), before = await begun(on)
  done(await on.send(looksAfter, sets({ components: 3 })))
  const text = { do: 'request', from: '/desk', component: '/', action: 'take in', with: { name: 'second', of: 'try/lamp' } }
  done(await on.send(one, take(before))), done(await on.send(one, { ...text, session: before }))
  refused(await on.send(one, { do: 'start', scenario: 'try/room' }), 'limit', '3')
})

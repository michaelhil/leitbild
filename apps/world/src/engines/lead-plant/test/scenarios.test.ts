// The five scenarios of the lead-cooled plant, each led as it is meant: a person has the instructor's role, and an AI has the desk where
// the scenario lets one run the plant, or else another person. Each starts with no fault; whoever is at the desk reads the unit and the two
// cards, and nothing of what can happen or is to come; the guide goes on
// as the plant answers; and what is to happen comes at its second. Where the plant would take hours, the guide is followed as far as
// minutes lead, and the test says where it stops.
//
// What a crew is to find out by itself lies in a file that only the engine of the moments reads: no look at the session and no look at
// the definitions tells it before it has come. What the scenario's own words say beforehand is not held here: what it is about, and the
// steps of its guide, whose last one says what happened; they stand in the scenario, where a look at definitions reads them.
//
// Here is what is so of all five, and the first of them; each of the others has a file of its own.
import { afterAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { lfrEvents } from '../laws/model.ts'
import { AI, begin, clear, ENGINES, fileOf, FIVE, inside, SETS_SPEED, stepsOf } from './five.ts'

afterAll(clear)

test.each(Object.keys(FIVE))('%s starts with no fault; the desk sees the unit and two cards and may open a procedure and a display, is refused all that can happen and all that changes the unit, and the instructor is not', async scenario => {
  const said = FIVE[scenario]!, { session, answer, written, said: moments, operator, desk, instructor, nothingOfEvents } = await begin(scenario)
  expect(answer).toMatchObject({ done: true, seen: { of: `${scenario}#1`, session: { speed: 0 } } })
  expect([answer.faults, (await instructor.look('/')).faults]).toEqual([undefined, undefined])

  // The unit begins where the scene began, and what can happen to it is beside it, not in it.
  expect(written.contains).toMatchObject({ unit: { of: 'lead-plant/unit', parameters: { start: said.start } }, events: { of: 'lead-plant/events' }, instructor: { role: { for: ['person'] } } })
  expect(stepsOf(written).map(([name]) => name)).toEqual([...said.steps])
  expect(moments.map(([name, { time, component, action }]) => [name, time, component, action])).toEqual(said.moments.map(([name, time, action]) => [name, time, action && '../events', action]))
  // What a crew is to find out lies in a file, named with the checksum of exactly these bytes, and the scenario holds none of it.
  const file = await fileOf(written)
  expect(file === undefined ? 'scenario' : 'file').toBe(said.where ?? 'scenario')
  if (file !== undefined) {
    // No moment there is called by what it lets happen or by what it was: neither by the event's name, nor by what the plant's own list
    // calls it, nor by a word that tells. The card shows what one with a text is called when it has come.
    for (const [name, { action, label }] of moments) {
      const event = lfrEvents.find(({ id }) => id === action), tells = [...(event ? [event.id, event.label] : []), ...said.tells!].map(word => word.toLowerCase())
      expect({ name, event: event !== undefined || action === undefined, tells: tells.filter(word => name.includes(word) || String(label).toLowerCase().includes(word)) }).toEqual({ name, event: true, tells: [] })
    }
    expect(file).toEqual({ file: `lead-plant/exercises/${scenario}/moments.json`, checksum: `sha256:${createHash('sha256').update(await Bun.file(join(ENGINES, file.file)).bytes()).digest('hex')}` })
    expect(inside(written, 'moments')).toEqual({ of: `${scenario}/moments`, parameters: { role: 'engine-desk' }, contains: { speed: { of: SETS_SPEED } } })
    // Before one has come, whoever leads is told how many there are, and no more: the card and the speed are no moments.
    expect((await instructor.look('/moments')).seen).toMatchObject({ variables: { moments: said.moments.length, came: 0 }, contains: { card: {} } })
    expect(Object.keys((await instructor.look('/moments')).seen.contains ?? {})).toEqual(['card', 'speed'])
  }
  // Every step that waits for the plant waits for a reading that a part of the unit tells: a number where it compares, yes or no where it asks.
  for (const [step, { until, 'is true': yes }] of stepsOf(written)) {
    if (typeof until !== 'string') continue
    const dot = until.lastIndexOf('.'), reads = (await desk.variables(`/${until.slice('../'.length, dot)}`))[until.slice(dot + 1)]
    expect({ step, reads: reads === null ? 'not set' : typeof reads }).toEqual({ step, reads: yes === undefined ? expect.stringMatching(/^(number|not set)$/) : 'boolean' })
  }

  // What the desk sees, and what it does not: neither what can happen, nor who lets it happen, nor a step or a moment before its time.
  expect(((await session.look(operator, { from: '/desk' })) as unknown as { seen: { name: string }[] }).seen.map(({ name }) => name)).toEqual(['/unit', '/guide/card', '/moments/card', '/moments/speed'])
  const hidden = ['/events', '/instructor', '/engine-desk', '/moments', '/guide', ...said.steps.map(name => `/guide/${name}`), ...(file === undefined ? said.moments.map(([name]) => `/moments/${name}`) : [])]
  for (const name of hidden) expect({ name, ...await desk.look(name) }).toMatchObject({ name, done: false, because: 'role' })
  // One that lies in a file is not there before it comes, and the desk is not told so.
  if (file !== undefined) for (const [name] of said.moments) expect({ name, ...await desk.look(`/moments/${name}`) }).toMatchObject({ name, done: false, because: 'role' })
  for (const event of new Set(['turbine-trip', ...said.moments.flatMap(([, , action]) => action ?? [])])) {
    expect({ event, ...await desk.act('/events', event) }).toMatchObject({ event, done: false, because: 'role' })
    expect({ event, ...await desk.act('/events', event, undefined, true) }).toMatchObject({ event, done: false, because: 'role' })
    expect({ event, ...await instructor.act('/events', event, undefined, true) }).toMatchObject({ event, done: true })
  }
  // What is hidden from a look is not hidden from what is kept or taken out: the desk changes nothing but the two shelves of the unit, where
  // it opens the procedure its guide names and a display, and an AI does not lead.
  expect(await desk.act('/unit/procedures', 'take in', { name: said.procedure, of: `lead-plant/procedures/${said.procedure}` })).toMatchObject({ done: true })
  expect(await desk.act('/unit/displays', 'take in', { name: 'core', of: 'lead-plant/displays/core' })).toMatchObject({ done: true })
  expect(Object.keys((await desk.look('/unit/procedures')).seen.contains ?? {})).toEqual([said.procedure])
  // The overview is open from the start: it follows how the unit stands.
  expect(Object.keys((await desk.look('/unit/displays')).seen.contains ?? {}).sort()).toEqual(['core', 'overview'])
  expect(await instructor.look('/')).toMatchObject({ done: true })
  expect((await instructor.look('/')).faults).toBeUndefined()
  expect(await desk.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: false, because: 'role' })
  // Time stands at the start, and the desk lets it pass from the speed that stands with the moments: it needs no leader for that.
  for (const speed of [10, 0]) {
    expect(await desk.act('/moments/speed', 'set speed', { speed })).toMatchObject({ done: true })
    expect(await desk.look('/')).toMatchObject({ seen: { session: { speed } } })
  }
  expect(await desk.act('/unit', 'keep', { as: `session/${session.name}/before`, means: 'Before.' })).toMatchObject({ done: false, because: 'role' })
  expect(await desk.act('/unit', 'set', { of: 'lead-plant/unit' })).toMatchObject({ done: false, because: 'role' })
  expect(await desk.act('/unit/plant/core', 'take out')).toMatchObject({ done: false, because: 'role' })
  expect(await session.request(AI, { component: '/instructor', action: 'take' })).toMatchObject({ done: false, because: 'role' })
  await nothingOfEvents()
}, 60_000)

test('lfr-01: a lead pump stopped, less load asked for and the second pump stopped lead the guide from its first step to its end', async () => {
  const { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01')
  await card('display'); await goOn(); await card('pump')
  expect(await desk.act('/unit/plant/lp1', 'set run', { to: 'Stop' })).toMatchObject({ done: true })
  await to(4); await card('pump'); await to(30); await card('load')
  expect(await desk.act('/unit/plant/tg', 'set load demand', { to: 40 })).toMatchObject({ done: true })
  await to(60); await card('load'); await to(480); await card('trip')
  expect(await desk.act('/unit/plant/lp2', 'set run', { to: 'Stop' })).toMatchObject({ done: true })
  await to(500); await card('after')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Lead pumps slow' })
  await goOn(); await card('reset'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 60_000)

test('lfr-01: whoever stops both pumps of a pair at once, as the start page asks, or trips the reactor by hand, is led on and never waits for what is over', async () => {
  for (const [does, why] of [[async (desk: Awaited<ReturnType<typeof begin>>['desk']) => { for (const pump of ['lp1', 'lp2']) await desk.act(`/unit/plant/${pump}`, 'set run', { to: 'Stop' }) }, 'Lead pumps slow'],
    [async (desk: Awaited<ReturnType<typeof begin>>['desk']) => { await desk.act('/unit/plant/prot', 'press manual trip') }, 'Manual reactor trip']] as const) {
    const { desk, to, card, goOn } = await begin('lfr-01')
    await card('display'); await goOn(); await card('pump')
    await does(desk); await to(90); await card('after')
    expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': why })
  }
}, 60_000)

import { expect, test } from 'bun:test'
import { type Data, type Named, checkDefinition, readOf } from '@leitbild/scenario'
import { begin, carriesOut, onDisk, start } from '../test-region.ts'
import { engine as guide } from './engine.ts'
import { type Said, lessons } from './test/lessons.ts'

const step = (parameters: Said, contains: Said = {}): Said => ({ of: 'tools/guide/step', parameters, contains })
const requests = (parameters: Said): Said => ({ of: 'tools/guide/request', parameters })
const guideOf = (contains: Said): Said => ({ guide: { of: 'tools/guide', parameters: { role: 'desk', leads: 'learner' }, contains } })
const part = { of: 'try/part' }

test('every definition of the three folders, and every lesson, is as the form says', () => {
  for (const one of [...onDisk, ...lessons]) expect(checkDefinition(one).faults ?? []).toEqual([])
  expect(lessons.flatMap(one => Object.keys(one.contains as object)).length).toBe(77)
})

// What happens beside the guide, as today's scenarios say it, and what whoever is led requests.
const happens: { readonly [lesson: string]: Said } = {
  'lesson/offsite power': { fault: { of: 'tools/moment', parameters: { time: 120, component: '../unit-1', action: 'open' } } },
  'lesson/frequency': { trip: { of: 'tools/moment', parameters: { time: 120, component: '../grid', action: 'trip' } } },
}
const does: { readonly [step: string]: readonly [string, string] } = { restore: ['/unit-1', 'close'], arrival: ['/truck-3', 'arrive'] }

test.each(lessons.filter(one => one.name !== 'lesson/border').map(one => [one.name as string]))('%s runs from its first step to its end', async name => {
  const own = lessons.find(one => one.name === name)!, base = lessons.find(one => one.name === own.of)
  const steps = Object.entries({ ...(base?.contains as object), ...(own.contains as object) } as { [name: string]: { parameters: Named<Data> } })
    .sort((a, b) => (a[1].parameters.number as number) - (b[1].parameters.number as number))
  const named = [...new Set([...JSON.stringify([own, base]).matchAll(/"\.\.\/([a-z0-9 -]+)/g)].map(found => found[1]!).filter(one => one !== 'assistant'))]
  const { session, at, look, act } = await start({
    ...Object.fromEntries(named.map(one => [one, part])), guide: { of: name, parameters: { role: 'desk', leads: 'learner' } },
    moments: { of: 'tools/moments', parameters: { role: 'desk' }, contains: happens[name] ?? {} },
  }, { more: lessons })
  expect((await look('/')).faults).toBeUndefined()
  const went: string[] = []
  for (let i = 0; i < 700; i++) {
    const card = await at('/guide/card')
    if (card.ended === true) break
    if (card.step !== went.at(-1)) {
      went.push(card.step as string)
      const said = steps.find(([one]) => one === card.step)![1].parameters, by = does[card.step as string]
      expect(card).toMatchObject({ label: said.label!, show: ((said.show ?? []) as string[]).map(one => one.replace('..', '')) })
      if (said.request !== undefined) expect(await session.request('ai ada', { from: '/assistant', component: '/talk', action: 'say', with: { words: 'Here it is.' } })).toMatchObject({ done: true })
      if (by !== undefined) expect(await act(...by)).toMatchObject({ done: true })
    }
    if (card['left by go on'] === true) expect(await act('/guide/card', 'go on')).toMatchObject({ done: true })
    else await session.pass(1)
  }
  expect(went).toEqual(steps.map(([one]) => one))
  expect(await at('/guide/card')).toMatchObject({ ended: true, step: '' })
  for (const [one, { parameters }] of steps) if (parameters.time !== undefined) expect((await at(`/guide/${one}`))['over at']).toBe(parameters.time)
})

test('shown, the guide requests by itself what the step names; tried, whoever is led does', async () => {
  const lesson = { unit: part, ...guideOf({
    lose: step({ number: 1, label: 'The power goes', until: '../unit.powered', 'is true': false, for: 2 }, { open: requests({ component: '../../unit', action: 'open' }) }),
    mend: step({ number: 2, label: 'Give it back', until: '../unit.powered', 'is true': true }, { close: requests({ when: 'alone', after: 3, component: '../../unit', action: 'close' }) }),
    why: step({ number: 3, label: 'What was open?', choices: ['the breaker', 'the door'], right: 'the breaker' }, { answer: requests({ when: 'alone', after: 1, component: '../card', action: 'answer', with: { choice: 'the breaker' } }) }),
  }) }
  const shown = await start(lesson, { led: false })
  await shown.session.pass(20)
  expect(await shown.at('/guide/card')).toMatchObject({ ended: true })
  expect(await shown.at('/unit')).toMatchObject({ powered: true })

  const tried = await start(lesson)
  await tried.session.pass(20)
  expect(await tried.at('/guide/card')).toMatchObject({ step: 'mend' })
  await tried.act('/unit', 'close')
  await tried.session.pass(2)
  expect(await tried.at('/guide/card')).toMatchObject({ step: 'why', choices: ['the breaker', 'the door'] })
  expect(await tried.act('/guide/card', 'go on')).toMatchObject({ done: false, because: 'engine' })
  expect(await tried.act('/guide/card', 'answer', { choice: 'the roof' })).toMatchObject({ done: false })
  expect(await tried.act('/guide/card', 'answer', { choice: 'the door' })).toMatchObject({ done: true, told: 'Not right.' })
  expect(await tried.at('/guide/card')).toMatchObject({ 'not right': ['the door'], ended: false })
  expect(await tried.act('/guide/card', 'answer', { choice: 'the breaker' })).toMatchObject({ done: true, told: 'Right.' })
  expect(await tried.at('/guide/card')).toMatchObject({ ended: true })
})

test('a step waits for a request that was done, from the role it names, since the step began', async () => {
  const { session, at, act } = await start({ unit: part, ...guideOf({
    first: step({ number: 1 }), close: step({ number: 2, 'request of': '../unit', request: 'close', 'request from': '../learner' }),
  }) })
  await act('/unit', 'open')
  await act('/unit', 'close') // before the step began
  await act('/guide/card', 'go on')
  await act('/unit', 'close') // refused: it is closed
  await session.pass(2)
  expect(await at('/guide/card')).toMatchObject({ step: 'close' })
  await act('/unit', 'open')
  await session.request('ai ada', { from: '/assistant', component: '/unit', action: 'close' }) // from another role
  await session.pass(2)
  expect(await at('/guide/card')).toMatchObject({ step: 'close' })
  await act('/unit', 'open')
  await act('/unit', 'close')
  await session.pass(1)
  expect(await at('/guide/card')).toMatchObject({ ended: true })
})

test('where the time stands, a step can let it run when it ends', async () => {
  const run = requests({ when: 'ends', component: '/', action: 'set', with: { session: { speed: 1 } } })
  const { session, at, act } = await start(guideOf({ start: step({ number: 1 }, { run }), later: step({ number: 2, time: 3 }) }), { says: { speed: 0 } })
  await session.pass(5)
  expect(await at('/guide/card')).toMatchObject({ step: 'start', 'left by go on': true })
  await act('/guide/card', 'go on')
  await session.pass(4)
  expect(await at('/guide/later')).toMatchObject({ 'over at': 3 })
})

test('a step that could never be over is refused where it is set, and nothing is changed', async () => {
  const { session, at } = await start({ unit: part, ...guideOf({ wait: step({ number: 1, until: '../unit.powered', 'is true': false }) }) })
  const refused = await session.request('person one', { from: '/learner', component: '/guide/wait', action: 'set', with: { parameters: { 'is true': null } } })
  expect(refused).toMatchObject({ done: false, because: 'engine' })
  expect((refused as { why: string }).why).toContain('"until" and one of')
  expect(await at('/guide/card')).toMatchObject({ step: 'wait' })
})

test('started again on its variables at any time, a guide goes on exactly where it was (40)', async () => {
  const said = { number: 0, label: '', say: '', show: [], offers: '', for: 0, choices: [] }, moves = ['/guide/card', '/guide/a', '/guide/b']
  const begun = { requested: false, 'so since': -1 }
  const run = async (stopAt?: number): Promise<unknown> => {
    let all: { [name: string]: Named<Data> } = { '/guide': { 'read before': 0 }, '/guide/card': { ended: false }, '/guide/a': begun, '/guide/b': begun }
    const readAt = (now: number) => readOf('/guide', {
      '/guide': { parameters: { role: '/desk', leads: '/learner' }, variables: all['/guide']!, contains: moves }, '/learner': { taken: true }, '/unit': { variables: { powered: now > 2 } },
      '/guide/card': { variables: all['/guide/card']! },
      '/guide/a': { parameters: { ...said, number: 1, until: '/unit.powered', 'is true': true, for: 3 }, variables: all['/guide/a']! },
      '/guide/b': { parameters: { ...said, number: 2, time: 9 }, variables: all['/guide/b']! },
    }, { moves, computedTo: now })
    let engine = await guide(readAt(0))
    for (let now = 0; now < 12; now++) {
      if (now === stopAt) engine = await guide(readAt(now))
      if (!('compute' in engine)) throw new Error('it refuses to start')
      const gave = await engine.compute(now + 1, readAt(now))
      if ('done' in gave) throw new Error(gave.why)
      for (const [name, variables] of Object.entries(gave.variables ?? {})) all = { ...all, [name]: { ...all[name], ...variables } }
    }
    return all
  }
  const whole = await run()
  expect(whole).toMatchObject({ '/guide/b': { 'over at': 9 }, '/guide/card': { ended: true } })
  for (let stopAt = 0; stopAt < 12; stopAt++) expect(await run(stopAt)).toEqual(whole)
})

const kept = 'agent/one/in the middle', keeps = await carriesOut('keep', { as: kept, means: 'A lesson in the middle.' })
test.skipIf(!keeps)('kept in the middle and started from that, a guide and its moments go on as the session that went on (skipped until a session carries out keep)', async () => {
  const lesson = lessons.find(one => one.name === 'lesson/offsite power')!, first = lessons.map(one => one.name === lesson.name ? {
    ...lesson, contains: { 'fault time': step({ number: 1, time: 6 }), loss: step({ number: 2, until: '../unit-1.powered', 'is true': false, for: 4 }), last: step({ number: 3, time: 15 }) } } : one)
  const went = await start({
    'unit-1': part, guide: { of: lesson.name, parameters: { role: 'desk', leads: 'learner' } },
    moments: { of: 'tools/moments', parameters: { role: 'desk' }, contains: { fault: { of: 'tools/moment', parameters: { time: 7, component: '../unit-1', action: 'open' } }, say: { of: 'tools/moment', parameters: { time: 12, say: 'It is late.' } } } },
  }, { more: first })
  await went.session.pass(9)
  expect(await went.act('/', 'keep', { as: kept, means: 'A lesson in the middle.' })).toMatchObject({ done: true })
  const again = await begin(went.definitions, kept), names = ['/unit-1', '/guide', '/guide/card', '/guide/loss', '/guide/last', '/moments/fault', '/moments/say']
  const all = async (one: typeof went) => Object.fromEntries(await Promise.all(names.map(async name => [name, await one.at(name)])))
  for (let i = 0; i < 10; i++) {
    await went.session.pass(1)
    await again.session.pass(1)
    expect(await all(again)).toEqual(await all(went))
  }
  expect(await again.at('/guide/card')).toMatchObject({ ended: true })
})

// The procedures of the lead-cooled plant on the frame: what the tool wrote of the seven pages of the wiki, and one session of a unit
// that has their shelf. Every reading a step names and every check reads is a variable of a part of the plant, a limit on a temperature
// is in kelvin as the reading is, and after a trip the procedure that the unit names is worked by what the plant reads.
import { afterAll, expect, test } from 'bun:test'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { type Data, type Definition, type Named, type Use, startSession } from '@leitbild/scenario'
import { allIn, type Held, laidOver } from '@leitbild/view'
import { engine as procedure } from '../../procedure/engine.ts'
import { definitionsOf, faultsOf, FOLDER, limitsPath, PAGES, pagesIn, plain, SHELF, wikiFolder, written } from '../tools/write-procedures.ts'
import { code, files, store } from './definitions.ts'

/** One unit with the shelf of its procedures in it, and a desk that sees and requests everything. */
const scenario: Definition = {
  form: 'definition/1', name: 'tools/lead unit with its procedures', means: 'One lead-cooled unit with the shelf of its procedures, and a desk.',
  contains: { desk: { of: 'people/desk' }, unit: { of: 'lead-plant/unit', contains: { procedures: { of: SHELF } } } },
}
const { definitions, clear } = await store(scenario)
afterAll(clear)
const unit = '/unit', plant = `${unit}/plant`, shelf = `${unit}/procedures`, last = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
/** The files as they are committed. */
const onDisk = async (name: string): Promise<Definition> => JSON.parse(await Bun.file(join(FOLDER, `${name}.json`)).text()) as Definition
type Offer = { readonly of: string; readonly label: string }
const offers = ((await onDisk(SHELF)).properties!.offers!.is as unknown as { readonly list: readonly Offer[] }).list
const all = await Promise.all([SHELF, ...offers.map(({ of }) => of)].map(onDisk))
const STOPS = ': stop here'

const wiki = wikiFolder(), unread = wiki === undefined ? 'LEITBILD_KNOWLEDGE_REPOSITORY does not say where the wiki lies' : PAGES.some(path => !existsSync(join(wiki, path)) || !existsSync(join(wiki, limitsPath(path)))) ? `${wiki} has not all seven pages, each with its page of limits` : undefined
test.skipIf(unread !== undefined)(`the written files are what the tool writes from the pages of the wiki${unread === undefined ? '' : ` (not checked: ${unread})`}`, async () => {
  const { definitions: made, counted } = definitionsOf(await pagesIn(wiki!))
  for (const one of made) expect(await Bun.file(join(FOLDER, `${one.name}.json`)).text()).toBe(written(one))
  expect(readdirSync(join(FOLDER, SHELF)).sort()).toEqual(made.slice(0, -1).map(one => `${last(one.name)}.json`).sort())
  expect([made.length - 1, counted.steps, counted.ways, counted.stops.length, counted.others, counted.read.size, counted.judged]).toEqual([7, 48, 140, 8, 19, 108, 0])
})

test.skipIf(unread !== undefined)(`every basis a step names stands under it as its reason, and what no step names stands with the procedure${unread === undefined ? '' : ` (not checked: ${unread})`}`, async () => {
  const pages = await pagesIn(wiki!), lower = (text: string): string => plain(text).toLowerCase()
  const stands = (among: readonly string[], one: string): boolean => among.some(text => text.replaceAll('**', '').toLowerCase().endsWith(lower(one)))
  let lines = 0, links = 0, sections = 0
  for (const { read: page, limits } of pages) {
    const made = all.find(one => one.name === `${SHELF}/${page.procedureId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)!, named = new Set<string>()
    for (const step of page.steps) {
      const because = (made.contains![step.id]!.parameters?.because ?? []) as readonly string[], here = `${page.procedureId} ${step.id}`
      for (const { kind, text } of step.blocks) if (kind === 'basis') {
        lines++
        for (const [, file = '', name = ''] of text.matchAll(/\]\(([^)#]*)#([^)]*)\)/g)) {
          links++
          const from = pages.find(other => other.limits.path.endsWith(`/${file}`))?.limits, section = from?.sections.get(name)
          expect(section, `${here}: ${file}#${name}`).toBeDefined()
          if (from === limits) named.add(name)
          expect(section!.said.length, `${here}: ${file}#${name} says something`).toBeGreaterThan(0)
          for (const one of section!.said) expect(stands(because, one), `${here}: "${one.slice(0, 60)}" of ${file}#${name}`).toBe(true)
        }
      }
      // A step with no basis has no reason of the page of limits, and none is made up for it.
      if (!step.blocks.some(({ kind }) => kind === 'basis' || kind === 'because')) expect(because, here).toEqual([])
    }
    // What the page of limits says before its sections, and every section no step of this procedure names, each under its title.
    const own = (made.parameters!.because as { readonly is: readonly string[] }).is, rest = [...limits.sections].filter(([name]) => !named.has(name))
    for (const one of limits.opening) expect(stands(own, one), `${page.procedureId}: "${one.slice(0, 60)}"`).toBe(true)
    for (const [, { title, said }] of rest) said.forEach((one, i) => expect(stands(own, i === 0 ? `${title}: ${one}` : one), `${page.procedureId}: "${title}"`).toBe(true))
    expect(own.length, page.procedureId).toBe(limits.opening.length + rest.reduce((sum, [, { said }]) => sum + said.length, 0))
    sections += limits.sections.size
  }
  expect([lines, links, sections]).toEqual([48, 49, 48])
})

test('seven procedures with 48 steps and 139 ways; every reading is a variable of a part, in its unit, and a temperature\'s limit is in kelvin', async () => {
  const sorts = (await definitions.read('lead-plant/plant') as Definition).contains!, told = new Map<string, Named<{ readonly unit?: string }>>()
  for (const [part, use] of Object.entries(sorts)) told.set(part, (await definitions.read(use!.of!) as Definition).variables ?? {})
  const wrong: string[] = [], read = new Set<string>(), stops: string[] = [], counted = { steps: 0, ways: 0, checked: 0, checks: 0, others: 0 }
  /** A reading as component.variable, with the unit said of it: the part has that variable, in that unit. */
  const reading = (where: string, ref: string, unit: string | undefined): void => {
    const dot = ref.lastIndexOf('.'), spec = told.get(ref.slice(0, dot))?.[ref.slice(dot + 1)]
    read.add(ref)
    if (spec === undefined) wrong.push(`${where}: no part tells ${ref}`)
    else if (spec.unit !== undefined && spec.unit !== unit) wrong.push(`${where}: ${ref} is told in ${spec.unit}, not in ${unit}`)
  }
  const checksIn = (where: string, inside: Named<Use | null>, deep: number): void => {
    for (const [name, check] of Object.entries(inside)) {
      const said = check!.parameters ?? {}, at = `${where}/${name}`
      if (check!.of === 'tools/procedure/checks') { checksIn(at, check!.contains!, deep + 1); continue }
      const [, up, part] = /^((?:\.\.\/)+)plant\/([a-z0-9-]+)$/.exec(check!.connected?.[0] ?? '') ?? []
      counted.checks++
      // From where the check stands, the way out to the unit is as long as it is deep in the shelf.
      if (part === undefined || up!.length !== 3 * deep || check!.connected!.length !== 1) { wrong.push(`${at}: it is connected with ${JSON.stringify(check!.connected)}`); continue }
      reading(at, `${part}.${said.variable as string}`, said.unit as string | undefined)
      const limits = ['at least', 'at most', 'above', 'below'].flatMap(how => (typeof said[how] === 'number' ? [said[how] as number] : []))
      if (limits.length === 0 && typeof said['is true'] !== 'boolean') wrong.push(`${at}: it compares nothing`)
      // A temperature is told in kelvin: its limit too, and the label says both, the page's degrees first.
      if (said.unit === 'K') for (const limit of limits) if (!String(said.label).includes(`${+(limit - 273.15).toFixed(2)} °C (${limit} K)`)) wrong.push(`${at}: ${said.label as string} for ${limit} K`)
      if (said.unit !== 'K' && /\(.* K\)/.test(String(said.label))) wrong.push(`${at}: ${said.label as string} is no temperature`)
    }
  }
  expect(offers.map(({ label }) => label)).toEqual(['LFR01-TRIP After a reactor trip', 'LFR01-START Start up again', 'LFR01-PUMPS Lead pumps lost', 'LFR01-NOPOWER No power, hold the lead with the dampers',
    'LFR01-GAS Steam in the gas?', 'LFR01-OUTLET Core outlet: A and B differ', 'LFR01-INLET Core inlet and pool bottom differ'])
  expect(faultsOf(all)).toEqual([])
  for (const [i, one] of all.slice(1).entries()) {
    const steps = one.contains!, { label, about } = one.parameters!
    if (one.name !== offers[i]!.of || one.of !== 'tools/procedure' || label!.is !== offers[i]!.label || about!.is !== '../plant') wrong.push(`${one.name}: it is not what the shelf offers`)
    for (const [id, step] of Object.entries(steps)) {
      const { number, label: what, does = [], reads } = step!.parameters as { readonly number: number; readonly label: string; readonly does?: readonly string[]; readonly reads?: { readonly list: readonly { readonly variable: string; readonly unit?: string }[] } }
      counted.steps++
      if (number !== Object.keys(steps).indexOf(id) + 1 || what === '' || (does.length === 0 && step!.contains === undefined)) wrong.push(`${one.name}/${id}: it has no number, no label or nothing to do`)
      for (const { variable, unit } of reads?.list ?? []) reading(`${one.name}/${id}`, variable, unit)
      for (const [name, way] of Object.entries(step!.contains ?? {})) {
        const { label: when, to, ends, 'goes on in': other } = way!.parameters as { readonly label: string; readonly to?: string; readonly ends?: boolean; readonly 'goes on in'?: string }, at = `${one.name}/${id}/${name}`
        counted.ways++
        if ([to !== undefined, ends === true, other !== undefined].filter(Boolean).length !== 1) wrong.push(`${at}: it leads to one place`)
        if (to !== undefined && !(to.slice(3) in steps && to.startsWith('../'))) wrong.push(`${at}: it leads to ${to}`)
        if (when.endsWith(STOPS) && !(ends === true && way!.contains === undefined)) wrong.push(`${at}: "${when}" is no end`)
        if (when.endsWith(STOPS)) stops.push(`${last(one.name)}/${id}: ${when}`)
        if (other !== undefined) {
          // Where it goes on is a label of the shelf, as the panel finds it, and the step behind it a step of that procedure.
          const [there, into] = other.split(', at the step '), next = all.slice(1)[offers.findIndex(offer => offer.label === there)]
          counted.others++
          if (next === undefined || (into !== undefined && !(into in next.contains!))) wrong.push(`${at}: it goes on in ${other}`)
        }
        if (way!.contains !== undefined) { counted.checked++; checksIn(at, way!.contains, 4) }
      }
    }
  }
  expect(wrong).toEqual([])
  expect(counted).toEqual({ steps: 48, ways: 140, checked: 48, checks: 167, others: 19 })
  expect(read.size).toBe(108)
  // What a page ends with "stop here" is an end of the procedure, and its label says that it is no good one.
  expect(stops).toEqual([
    'lfr01-trip/check-rods: Power above the limit: stop here', 'lfr01-trip/check-heat: Feedwater flows, and the lead does not cool in 15 minutes: stop here',
    'lfr01-gas/trip-by-hand: Power above the limit: stop here', 'lfr01-gas/isolate-all: Moisture still rises: stop here',
    'lfr01-outlet/which-is-right: Neither is right: stop here', 'lfr01-outlet/back-at-550: Not there after 15 minutes: stop here',
    'lfr01-inlet/which-is-right: Not clear after 15 minutes: stop here', 'lfr01-inlet/back-at-550: Not there after 15 minutes: stop here',
  ])
})

/** A session of the unit with somebody at the desk. The procedures are engines of their own, beside the plant's. */
const begun = async () => {
  const { answer, session } = await startSession({ definitions, code: { ...code, procedure }, files, name: 'try-1', by: 'person one', scenario: scenario.name })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const took = await session.request('person one', { component: '/desk', action: 'take' })
  if (!took.done) throw new Error(took.why)
  const look = (component: string) => session.look('person one', { from: '/desk', component }) as unknown as Promise<{ readonly seen: { readonly variables: Named<Data>; readonly parameters?: Named<Data> }; readonly faults?: unknown }>
  const act = (component: string, action: string, sent?: Named<Data>, tried?: true) => session.request('person one', { from: '/desk', component, action, ...(sent && { with: sent }), ...(tried && { tried }) })
  /** Time passes with somebody looking, so that the session does not rest. */
  const pass = async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 20) { await session.pass(Math.min(20, left)); await look('/desk') } }
  /** What one look at everything tells, and the look is over. */
  const everything = async (): Promise<ReadonlyMap<string, Held>> => {
    const closes = new AbortController(), told = await session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal)
    closes.abort()
    if (!told.done || told.seen === undefined) throw new Error(JSON.stringify(told))
    return allIn('/', laidOver(undefined, told.seen as Use)!)
  }
  if (!(await act('/', 'set', { session: { speed: 1 } })).done) throw new Error('the session does not run')
  return { act, look, pass, everything, variables: async (component: string) => (await look(component)).seen.variables }
}

test('no line to tick states a reading: a check says to look whether it is so, and each procedure says what a tick means', () => {
  let looked = 0
  for (const one of all.slice(1)) {
    expect((one.parameters!.applies as { readonly is: string }).is).toContain('A tick beside a check does not say that the check is met')
    for (const [id, step] of Object.entries(one.contains!)) for (const line of (step!.parameters!.does ?? []) as readonly string[]) {
      if (line.startsWith('Check whether this is so: ')) looked++
      else expect(line, `${one.name}/${id}`).not.toMatch(/ — /)
    }
  }
  expect(looked).toBe(87)
  // Waiting without power: whoever goes back because both buses are still dead ticks nothing that is not so.
  const wait = all.find(({ name }) => name === `${SHELF}/lfr01-nopower`)!.contains!.wait!
  expect(wait.parameters!.does).toEqual([expect.stringMatching(/^Wait for the shortest of these: /), 'While you wait, look at the buses every half hour.', 'Check whether this is so: Buses — AT LEAST ONE POWERED.'])
})

test('after a trip by hand the shelf offers the procedure that the unit names, and its first steps go by what the plant reads', async () => {
  const { act, look, pass, variables } = await begun()
  await pass(2)
  expect(await act(`${plant}/prot`, 'press manual trip')).toMatchObject({ done: true })
  await pass(1)
  const fits = (await variables(unit)).procedure, offer = offers.find(({ label }) => label === fits)!, it = `${shelf}/lfr01-trip`
  expect([fits, offer]).toEqual(['LFR01-TRIP After a reactor trip', { of: `${SHELF}/lfr01-trip`, label: 'LFR01-TRIP After a reactor trip' }])
  expect(await act(shelf, 'take in', { name: last(offer.of), of: offer.of })).toMatchObject({ done: true })
  expect((await look(it)).seen).toMatchObject({ parameters: { label: fits, about: '../plant' }, variables: { progress: 'not begun' } })
  expect(await act(it, 'begin')).toMatchObject({ done: true, told: expect.stringContaining('Check that the reactor is shut down') })
  const go = async (step: string, way: string) => {
    for (const [i] of ((await look(`${it}/${step}`)).seen.parameters!.does as readonly string[]).entries()) await act(`${it}/${step}`, 'mark', { line: i + 1 })
    return act(`${it}/${step}`, 'confirm', { way })
  }
  // One second after the trip the rods are on their way in: the way on is not met, and it is not taken without a reason.
  expect([await variables(`${it}/check-rods/reactor-shut-down/check-01`), await variables(`${it}/check-rods/reactor-shut-down`)]).toMatchObject([{ met: 'no', reads: { is: false } }, { met: 'no' }])
  expect(await go('check-rods', 'reactor-shut-down')).toMatchObject({ done: false, why: expect.stringContaining('no: All shutdown rods in: yes') })
  // The way that the page ends with "stop here" would end the procedure: tried, it leaves it where it is.
  expect(await act(`${it}/check-rods`, 'confirm', { way: 'power-above-the-limit', why: 'to try it' }, true)).toMatchObject({ done: true, told: expect.stringContaining('at its end') })
  expect(await variables(it)).toMatchObject({ progress: 'under way', step: `${it}/check-rods` })
  await pass(20)
  expect([await variables(`${it}/check-rods/reactor-shut-down/check-01`), await variables(`${it}/check-rods/reactor-shut-down/check-02`)]).toMatchObject([{ met: 'yes', reads: { is: true } }, { met: 'yes', reads: { is: expect.any(Number) } }])
  expect(await go('check-rods', 'reactor-shut-down')).toMatchObject({ done: true, told: expect.stringContaining('Check that both buses have power') })
  // A way into another procedure names it as the shelf offers it, with the step to begin at.
  expect(await act(`${it}/check-buses`, 'confirm', { way: 'both-buses-dead-two-days-or', why: 'to try it' }, true)).toMatchObject({ done: true, told: expect.stringContaining('Go on in: LFR01-NOPOWER No power, hold the lead with the dampers, at the step set-dampers.') })
  expect(await go('check-buses', 'both-buses-have-power')).toMatchObject({ done: true, told: expect.stringContaining('Check that the lead pumps run') })
  expect(await go('check-pumps', 'all-pumps-run')).toMatchObject({ done: true, told: expect.stringContaining('Check that no lead gets too cold') })
  // The page says 380°C, the check 653.15 K, and the plant tells its coldest lead in kelvin: the check reads that very number.
  const coldest = (await variables(`${plant}/cold`))['coldest-lead'] as number, cold = `${it}/check-cold/no-lead-too-cold`
  expect(coldest).toBeGreaterThan(653.15)
  expect((await look(`${cold}/check-01`)).seen).toMatchObject({ parameters: { label: 'Coldest lead anywhere: at least 380 °C (653.15 K)', 'at least': 653.15, unit: 'K' }, variables: { met: 'yes', reads: { is: coldest } } })
  expect(await variables(cold)).toEqual({ met: 'yes' })
  expect(await go('check-cold', 'no-lead-too-cold')).toMatchObject({ done: true, told: expect.stringContaining('Check that the heat is taken from the lead') })
  expect(await variables(it)).toMatchObject({ progress: 'under way', step: `${it}/check-heat` })
  expect(await look('/')).not.toHaveProperty('faults')
}, 30_000)

test('every procedure is taken in from the shelf, and each of its steps is begun at and left by each of its ways; at power every check reads something', async () => {
  const { act, everything, look, pass } = await begun(), wrong: string[] = [], done = { begun: 0, left: 0, read: 0 }
  await pass(5)
  for (const { of, label } of offers) {
    const it = `${shelf}/${last(of)}`, taken = await act(shelf, 'take in', { name: last(of), of })
    if (!taken.done) { wrong.push(`${of}: ${JSON.stringify(taken)}`); continue }
    const now = await everything(), inside = (name: string): readonly Held[] => now.get(name)!.contains.map(one => now.get(one)!)
    if (now.get(it)!.parameters?.label !== label || inside(it).length === 0) wrong.push(`${of}: it has no step or another label`)
    for (const step of inside(it)) {
      const started = await act(it, 'begin', { at: last(step.name) })
      if (!started.done) { wrong.push(`${step.name}: ${JSON.stringify(started)}`); continue }
      done.begun++
      for (const way of inside(step.name)) if ((await act(step.name, 'confirm', { way: last(way.name), why: 'to try it' }, true)).done) done.left++; else wrong.push(`${way.name}: it is not confirmed`)
      await act(it, 'stop')
    }
    // What a check reads is there: of a variable that the plant has not, it would be unknown.
    const checks = [...(await everything()).values()].filter(({ name, of: what }) => name.startsWith(`${it}/`) && String(what).startsWith('tools/procedure/check#'))
    done.read += checks.filter(({ variables }) => ['yes', 'no'].includes(String((variables as Named<Data>).met)) && (variables as Named<Data>).reads !== null).length
    wrong.push(...checks.filter(({ variables }) => (variables as Named<Data>).reads === null || (variables as Named<Data>).met === 'unknown').map(({ name }) => `${name}: it reads nothing`))
    if (!(await act(it, 'take out')).done) wrong.push(`${it}: it is not closed`)
  }
  expect(wrong).toEqual([])
  expect(done).toEqual({ begun: 48, left: 140, read: 167 })
  expect(await look('/')).not.toHaveProperty('faults')
}, 60_000)

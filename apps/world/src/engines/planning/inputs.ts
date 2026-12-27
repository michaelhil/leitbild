// The components of a schedule, said as the solver reads them. A name that leads to nothing, or to another sort of component, is a
// fault with its place and its reason: the change that made it is then refused, and a schedule never stands half said.
import type { Data, Named, Read, ReadComponent } from '@leitbild/scenario'
import { instantOf, sayer } from './hours.ts'
import type { Due, Inputs, Job, Longest, Metric, Period, Problem, Rule, Source, Way } from './solver.ts'

export type Said = {
  readonly inputs: Inputs
  /** What the engine sees itself: what the solver does not read, or would not refuse. */
  readonly problems: readonly Problem[]
  /** Every condition with whether it holds now. */
  readonly holds: ReadonlyMap<string, boolean | null>
  readonly nameOf: (key: string) => string
  readonly say: (instant: string) => string
}
const METRIC: Named<Metric> = { late: 'lateness', cost: 'extra-cost', finish: 'finish', 'hours out': 'unavailable-hours', 'longest out': 'span-over' }
const DOES = { work: 'work', 'takes out': 'tag-out', 'tests and puts back': 'test' } as const
const WAITS = { 'finish before start': 'FS', 'start before start': 'SS', 'finish before finish': 'FF' } as const
const KNOWN = { planned: 'planner', assumed: 'assumption', 'looked up': 'reference' } as const
const STEP_MS = { '30 min': 1_800_000, '30 s': 30_000 } as const

/** A key of the solver for a component: its name in the schedule, in the signs a key may have. */
export const keyIn = (schedule: string, name: string): string => {
  const key = name.slice(schedule.length + 1).replaceAll('/', '.').replaceAll(' ', '_')
  if (key.length > 64) throw new Error(`${name}: its name in the schedule is longer than 64 signs`)
  return key
}
const nameIn = (schedule: string, key: string): string => `${schedule}/${key.replaceAll('.', '/').replaceAll('_', ' ')}`

const lastPart = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
const parentOf = (name: string): string => name.slice(0, name.lastIndexOf('/'))
/** What is said, or nothing where a name is not set. */
const some = <T>(name: string, x: T | undefined): object => (x === undefined ? {} : { [name]: x })

/** Whether what a condition names is as it says. Null: it cannot be read. */
const holdsNow = (read: Read, { parameters: p }: ReadComponent, here: string): boolean | null => {
  const named = p.variable as string | undefined, dot = named?.lastIndexOf('.') ?? -1
  if (named === undefined || dot < 0) throw new Error(`${here}: "variable" says which variable it is, as component.variable`)
  if (['is true', 'is text', 'at least', 'at most'].every(one => p[one] === undefined)) throw new Error(`${here}: say "is true", "is text", "at least" or "at most"`)
  const is = read.component(named.slice(0, dot))?.variables[named.slice(dot + 1)]
  if (is === undefined || is === null) return null
  return (p['is true'] === undefined || is === p['is true']) && (p['is text'] === undefined || is === p['is text'])
    && (p['at least'] === undefined || (typeof is === 'number' && is >= (p['at least'] as number))) && (p['at most'] === undefined || (typeof is === 'number' && is <= (p['at most'] as number)))
}

export const saidOf = (read: Read): Said => {
  const top = read.engine, all = read.moves.map(name => [name, read.component(name)!] as const), { parameters: own } = read.component(top)!
  if (read.date === undefined) throw new Error('its scenario says no "date", so its time has no day')
  const zone = own['time zone'] as string, step = own.step as keyof typeof STEP_MS, currency = own.currency as string
  let say: (instant: string) => string
  try { say = sayer(zone) } catch { throw new Error(`"${zone}" is no time zone, such as "Europe/Oslo"`) }
  const of = (sort: string): readonly (readonly [string, ReadComponent])[] => all.filter(([, one]) => one.ofs.includes(`planning/${sort}`))
  const sorts = new Map(all.map(([name, one]) => [name, one.ofs])), key = (name: string): string => keyIn(top, name)
  const label = (name: string, one: ReadComponent): string => (one.parameters.label as string | undefined) ?? lastPart(name)
  const needed = <T extends Data>(here: string, p: Named<Data>, what: string): T => {
    if (p[what] === undefined) throw new Error(`${here} says no "${what}"`)
    return p[what] as T
  }
  /** The key of a component that is named: one of this schedule and of the sort that is meant. */
  const keyOf = (here: string, name: string, ...meant: readonly string[]): string => {
    if (!meant.some(sort => sorts.get(name)?.includes(`planning/${sort}`))) throw new Error(`${here}: ${name} is no ${meant.join(' or ')} of this schedule`)
    return key(name)
  }
  const wayOf = (here: string, name: string): Way => ({ choice: keyOf(here, parentOf(name), 'choice'), option: keyOf(here, name, 'way') })
  const hour = (here: string, p: Named<Data>, what: string): string | undefined => (p[what] === undefined ? undefined : instantOf(p[what] as string, `${here}: "${what}"`))
  const listOf = (here: string, p: Named<Data>, what: string): readonly Named<Data>[] => {
    const list = p[what] === undefined ? [] : (p[what] as { readonly list?: Data }).list
    if (!Array.isArray(list)) throw new Error(`${here}: "${what}" is {"list": [...]}`)
    return list as readonly Named<Data>[]
  }
  const periods = (here: string, p: Named<Data>, what: string): readonly Period[] => listOf(here, p, what).map(one => {
    const start = hour(here, one, 'from'), end = hour(here, one, 'to')
    if (start === undefined || end === undefined || start >= end) throw new Error(`${here}: "${what}" has hours that do not end after they start`)
    return { start, end }
  })
  const source = (p: Named<Data>): Source => ({ by: KNOWN[p.known as keyof typeof KNOWN], ...some('note', p.note) })
  const inside = (name: string, sort: string) => of(sort).filter(([one]) => parentOf(one) === name)

  const least = new Map(of('rule/least test').map(([name, { parameters: p }]) => {
    const task = needed<string>(name, p, 'task')
    keyOf(name, task, 'task')
    if (read.component(task)!.parameters.does !== 'tests and puts back') throw new Error(`${name}: ${task} is no test`)
    return [task, { value: needed<number>(name, p, 'hours'), unit: 'h' as const, words: (p.say as string | undefined) ?? 'The least time this test is given.' }]
  }))
  const problems: Problem[] = [], holds = new Map<string, boolean | null>()
  const jobs = of('task').map(([name, one]): Job => {
    const { parameters: p } = one, on = p.on as readonly string[], lasts = needed<number>(name, p, 'lasts'), minimum = least.get(name), low = p['at least'] as number | undefined, high = p['at most'] as number | undefined
    if (p.does === 'work' && on.length > 1) throw new Error(`${name} is work on ${on.length} items: work is on one, or on none`)
    if (minimum !== undefined && lasts < minimum.value) problems.push({ about: [name], why: `${label(name, one)} is shorter than the ${minimum.value} h it must be given at least.`, stops: true })
    for (const [asked, condition] of inside(name, 'condition')) {
      const now = holdsNow(read, condition, asked), means = (condition.parameters.say as string | undefined) ?? lastPart(asked)
      holds.set(asked, now)
      if (now !== true) problems.push({ about: [asked, name], why: `${label(name, one)}: ${now === null ? 'it is not known yet whether' : 'it is not so now that'} "${means}"`, stops: false })
    }
    return {
      key: key(name), title: label(name, one), kind: DOES[p.does as keyof typeof DOES], equipment: on.map(item => keyOf(name, item, 'item')),
      isolation: p.does === 'work' && on.some(item => read.component(item)!.parameters['taken out for work'] === true) ? 'inside' : 'none',
      duration: { value: lasts, unit: 'h', calendar: p.counts === 'all hours' ? 'elapsed' : 'working', ...(low === undefined && high === undefined ? {} : { range: { low: low ?? lasts, high: high ?? lasts } }), origin: source(p) },
      durationWith: [], ...some('minimum', minimum),
      needs: inside(name, 'need').map(([asked, { parameters: need }]) => ({ anyOf: needed<readonly string[]>(asked, need, 'any of').map(crew => keyOf(asked, crew, 'crew')), amount: need['how many'] as number, handover: need['hands over'] as boolean })),
      continuous: p['in one go'] as boolean, ...some('method', p.way === undefined ? undefined : wayOf(name, p.way as string)),
      ...some('notBefore', p['not before'] === undefined ? undefined : { at: hour(name, p, 'not before')!, words: (p.note as string | undefined) ?? 'It cannot start earlier.', source: source(p) }),
      ...some('target', p['aims at'] === undefined ? undefined : { finishBy: hour(name, p, 'aims at')!, words: (p.note as string | undefined) ?? 'It should be finished by then.' }),
      checks: [], ...some('lock', p['fixed at'] === undefined ? undefined : { start: hour(name, p, 'fixed at')! }), tags: (p.tags as readonly string[]).map(tag => tag.replaceAll(' ', '-')),
    }
  })
  const ruled = (name: string, p: Named<Data>, words: string) => ({ key: key(name), words: (p.say as string | undefined) ?? words, source: source(p) })
  const rules: Rule[] = [
    ...of('rule/protected').map(([name, { parameters: p }]): Rule => ({ kind: 'protected', ...ruled(name, p, 'These stay in service.'), equipment: (p.items as readonly string[]).map(item => keyOf(name, item, 'item')) })),
    ...of('rule/in service').map(([name, { parameters: p }]): Rule => {
      const start = hour(name, p, 'from'), end = hour(name, p, 'to')
      if ((start === undefined) !== (end === undefined)) throw new Error(`${name} says one of "from" and "to": say both, or neither`)
      return { kind: 'keep-in-service', ...ruled(name, p, 'So many stay in service.'), atLeast: p['at least'] as number, ...some('during', start === undefined ? undefined : { start, end }),
        members: (p.of as readonly string[]).map(one => (sorts.get(one)?.includes('planning/item') ? { equipment: key(one) } : { resource: keyOf(name, one, 'item', 'crew') })) }
    }),
    ...of('rule/longest out').map(([name, { parameters: p }]): Longest => ({ kind: 'span-limit', ...ruled(name, p, 'It is out no longer than that.'), group: keyOf(name, needed(name, p, 'group'), 'group'), limit: { value: needed(name, p, 'hours'), unit: 'h' }, singleEntry: p.once as boolean })),
    ...of('rule/due').map(([name, { parameters: p }]): Due => ({ kind: 'due', ...ruled(name, p, 'It is finished by then.'), job: keyOf(name, needed(name, p, 'task'), 'task'), finishBy: instantOf(needed(name, p, 'by'), `${name}: "by"`) })),
  ]
  const goals = [...of('goal')].sort(([, a], [, b]) => (a.parameters.number as number) - (b.parameters.number as number)).map(([name, { parameters: p }], i, sorted) => {
    if (sorted[i + 1]?.[1].parameters.number === needed(name, p, 'number')) throw new Error(`${name} and ${sorted[i + 1]![0]} have the same number`)
    const metric = METRIC[needed<string>(name, p, 'least')]!, unit = metric === 'extra-cost' ? currency : 'h', groups = (p.groups as readonly string[]).map(group => keyOf(name, group, 'group')), tags = (p.tags as readonly string[]).map(tag => tag.replaceAll(' ', '-'))
    return { metric, ...(groups.length + tags.length === 0 ? {} : { scope: { ...(groups.length > 0 ? { groups } : {}), ...(tags.length > 0 ? { tags } : {}) } }), ...some('threshold', p.past === undefined ? undefined : { value: p.past as number, unit }), tolerance: { value: p['near enough'] as number, unit } }
  })
  if (goals.length === 0) throw new Error('it contains no goal: with none, no option is better than another')
  const start = instantOf(needed(top, own, 'from'), `${top}: "from"`), end = instantOf(needed(top, own, 'to'), `${top}: "to"`), now = Date.parse(read.date) + read.computedTo * 1000
  if (start >= end) throw new Error('its "to" is not after its "from"')
  const inputs: Inputs = {
    // The step in which now lies still counts: work may start in it.
    settings: { title: own.label as string, timeZone: zone, window: { start, end }, dataDate: new Date(Math.floor(now / STEP_MS[step]) * STEP_MS[step]).toISOString(), grid: step === '30 s' ? '30s' : '30min', currency, scene: null },
    equipment: of('item').map(([name, one]) => ({ key: key(name), label: label(name, one), supportedBy: (one.parameters['fed by'] as readonly string[]).map(other => keyOf(name, other, 'item')),
      ...some('group', one.parameters.group === undefined ? undefined : keyOf(name, one.parameters.group as string, 'group')), ...some('function', (one.parameters.does as string | undefined)?.replaceAll(' ', '-')) })),
    groups: of('group').map(([name, one]) => ({ key: key(name), label: label(name, one) })),
    calendars: of('shifts').map(([name, one]) => ({ key: key(name), label: label(name, one), weekly: listOf(name, one.parameters, 'weekly'), periods: periods(name, one.parameters, 'open'), except: periods(name, one.parameters, 'closed'), source: source(one.parameters) })),
    resources: of('crew').map(([name, one]) => ({ key: key(name), label: label(name, one), kind: one.ofs.includes('planning/tool') ? 'tool' : 'crew', count: one.parameters.count as number, ...some('crewSize', one.parameters.persons),
      calendar: keyOf(name, needed(name, one.parameters, 'shifts'), 'shifts'), attributes: [], ...some('maxJobs', one.parameters['most tasks']), source: source(one.parameters) })),
    purchases: of('purchase').map(([name, one]) => {
      const { parameters: p } = one, ordered = hour(name, p, 'ordered at')
      if ((p.shifts === undefined) === (p.open === undefined)) throw new Error(`${name}: say "shifts" or "open", one of them`)
      return { key: key(name), label: label(name, one), resource: keyOf(name, needed(name, p, 'for'), 'crew'), adds: p.shifts === undefined ? { periods: periods(name, p, 'open') } : { calendar: keyOf(name, p.shifts as string, 'shifts') }, replaces: periods(name, p, 'instead of'),
        price: { ...some('once', p.once), ...some('perPersonHour', p['per person and hour']), ...some('perPeriodUsed', p['per use']) }, ...some('orderBy', hour(name, p, 'order by')), ...some('ordered', ordered === undefined ? undefined : { at: ordered, by: { kind: 'human' } }), allowed: p.allowed as boolean }
    }),
    methods: of('choice').map(([name, one]) => ({ key: key(name), label: label(name, one), options: inside(name, 'way').map(([way, { parameters: p }]) => ({
      key: key(way), label: (p.label as string | undefined) ?? lastPart(way), fixedCost: p.cost as number, ...some('words', p.note), ...some('caveats', p.warns === undefined ? undefined : [{ label: (p.label as string | undefined) ?? lastPart(way), words: p.warns as string }]) })) })),
    jobs,
    links: [
      ...of('task').flatMap(([name, { parameters: p }]) => (p.after as readonly string[]).map(other => ({ from: keyOf(name, other, 'task'), to: key(name), type: 'FS' as const, lag: { value: 0, unit: 'h' as const } }))),
      ...of('link').map(([name, { parameters: p }]) => ({ from: keyOf(name, needed(name, p, 'from'), 'task'), to: keyOf(name, needed(name, p, 'to'), 'task'), type: WAITS[p['waits for'] as keyof typeof WAITS], lag: { value: p.hours as number, unit: 'h' as const }, ...some('method', p.way === undefined ? undefined : wayOf(name, p.way as string)) })),
    ],
    rules, goals, world: { refreshedAt: null, facts: [] },
  }
  return { inputs, problems, holds, nameOf: key => nameIn(top, key), say }
}
/** What a schedule says, without the hour it is now: an option holds for as long as this is the same. */
export const sameAs = (a: Inputs, b: Inputs): boolean => {
  const text = ({ settings: { dataDate: _now, ...settings }, ...more }: Inputs): string => JSON.stringify({ settings, ...more })
  return text(a) === text(b)
}

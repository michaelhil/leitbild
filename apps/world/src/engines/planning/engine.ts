// Planning: the engine of a schedule of work. It reads the tasks, crews and rules the schedule contains, says what is missing, and has
// the options worked out by a solver, which it reaches by one port (solver.ts). Between two computings it holds only what it
// read last; everything it needs to go on is in variables.
import { solverForEngine } from '@leitbild/schedule'
import { type CarriedOut, type Computed, type Data, type EngineCode, type Later, type Named, type Read, type Refusal, type Requested, type Use, type Variables, isRefusal } from '@leitbild/scenario'
import { inTurn } from '../own-programs.ts'
import { instantOf } from './hours.ts'
import { type Said, keyIn, sameAs, saidOf } from './inputs.ts'
import { type Wanted, inShort, optionsIn, otherwise, shownIn, tasksOf, toldOf, useOf, wantedOf, wholeOf } from './options.ts'
import type { Option, Problem, Question, Solver, WhatIf } from './solver.ts'
import { waitsFor } from './turn.ts'

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const orRefuse = async <T extends object>(does: () => Later<T>, instead: string): Promise<T | Refusal> => {
  try { return await does() } catch (fault) { return no((fault as Error).message, instead) }
}
const MEND = 'Send what is missing, or take that component out.'

/** What is now otherwise than it was: only that is given. */
const changed = (read: Read, all: Variables): Variables => Object.fromEntries(Object.entries(all).flatMap(([name, now]) => {
  const { variables: was } = read.component(name)!, news = Object.entries(now).filter(([one, x]) => JSON.stringify(was[one] ?? null) !== JSON.stringify(x))
  return news.length === 0 ? [] : [[name, Object.fromEntries(news)]]
}))
const merged = (a: Variables, b: Variables): Variables => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(name => [name, { ...a[name], ...b[name] }]))

/** What is to be tried, where anything was sent. */
const whatIfOf = (read: Read, { inputs }: Said, sent: Named<Data>): WhatIf | undefined => {
  if (Object.keys(sent).length === 0) return undefined
  const top = read.engine, key = (name: Data): string => {
    if (!read.moves.includes(name as string)) throw new Error(`${name as string} is not in this schedule`)
    return keyIn(top, name as string)
  }
  const sentKey = (what: string, all: readonly { readonly key: string }[]): string | undefined => {
    if (sent[what] === undefined) return undefined
    const found = key(sent[what])
    if (!all.some(one => one.key === found)) throw new Error(`${sent[what] as string} is no ${what} of this schedule`)
    return found
  }
  const task = sentKey('task', inputs.jobs), group = sentKey('group', inputs.groups), words = 'Asked for this option alone.', source = { by: 'planner' as const }
  if ((task === undefined) !== (sent.by === undefined) || (group === undefined) !== (sent.hours === undefined)) throw new Error('"task" goes with "by", and "group" with "hours"')
  if (task !== undefined && group !== undefined) throw new Error('one rule more can be tried at a time: "task" with "by", or "group" with "hours"')
  const goals = read.moves.filter(name => read.component(name)!.ofs.includes('planning/goal')).sort((a, b) => (read.component(a)!.parameters.number as number) - (read.component(b)!.parameters.number as number))
  const first = sent.first as string | undefined, goal = first === undefined ? -1 : goals.indexOf(first)
  if (first !== undefined && goal < 0 && !inputs.groups.some(one => one.key === key(first))) throw new Error(`${first} is no goal and no group of this schedule`)
  const ways = (sent.ways as readonly string[] | undefined)?.map(name => {
    const option = key(name), choice = inputs.methods.find(one => one.options.some(way => way.key === option))
    if (choice === undefined) throw new Error(`${name} is no way of this schedule`)
    return { choice: choice.key, option }
  })
  const buy = (sent.buys as readonly string[] | undefined)?.map(name => {
    if (!inputs.purchases.some(one => one.key === key(name))) throw new Error(`${name} is no purchase of this schedule`)
    return key(name)
  })
  return {
    label: (sent.label as string | undefined) ?? 'Tried', ...(ways === undefined ? {} : { methods: ways }), ...(buy === undefined ? {} : { buy }),
    ...(task === undefined ? {} : { also: [{ kind: 'due', key: 'asked', job: task, finishBy: instantOf(sent.by as string, '"by"'), words, source }] }),
    ...(group === undefined ? {} : { also: [{ kind: 'span-limit', key: 'asked', group, limit: { value: sent.hours as number, unit: 'h' }, singleEntry: false, words, source }] }),
    ...(first === undefined ? {} : { lead: goal < 0 ? { group: key(first) } : { goal } }),
  }
}

type Tried = Wanted & { readonly whatIf: WhatIf }
/** What the scenario tries with every working out: each `planning/try` as the solver reads it, and what is wrong with one. */
const triesOf = (read: Read, said: Said): { readonly tries: readonly Tried[]; readonly wrong: readonly Problem[] } => {
  const tries: Tried[] = [], wrong: Problem[] = []
  for (const name of read.moves) {
    const one = read.component(name)!
    if (!one.ofs.includes('planning/try')) continue
    const { label = name.slice(name.lastIndexOf('/') + 1), ...asks } = one.parameters
    try {
      if (Object.keys(asks).length === 0) throw new Error('it says nothing that is to be tried')
      tries.push({ answers: name, 'requested with': asks, whatIf: whatIfOf(read, said, { ...asks, label })! })
    } catch (fault) { wrong.push({ about: [name], why: `The try "${label as string}": ${(fault as Error).message}.`, stops: true }) }
  }
  return { tries, wrong }
}

/** `begin`: is given what the solver tells the process of each program it starts. */
export const planningOver = (begin: (began: (process: number) => void) => Solver): EngineCode => async started => {
  // Read once before a solver is begun: a schedule that cannot be read starts none.
  const unfit = await orRefuse(() => saidOf(started), MEND)
  if ('done' in unfit) return unfit
  let tells: (process: number) => void = () => {}
  const solver = begin(process => tells(process))
  /** What starts a program of the solver: one plan at a time over the whole server, and whoever has to wait is told so. */
  const solved = <T extends object>(read: Read, does: () => Promise<T>): Promise<T | Refusal> => inTurn(read, waitsFor, began => { tells = began; return does() })
  let last: { readonly now: string; readonly holds: string } | undefined, work: { readonly of: string; readonly is: Variables } | undefined
  const problemsOf = (said: Said): readonly Problem[] => [...said.problems, ...solver.check(said.inputs)]
  const momentOf = ({ inputs, holds }: Said) => ({ now: inputs.settings.dataDate, holds: JSON.stringify([...holds]) })

  /** When every crew and tool is at work: worked out again when their shifts are others. */
  const atWork = ({ inputs, nameOf, say }: Said): Variables => {
    const of = JSON.stringify([inputs.settings.window, inputs.settings.grid, inputs.settings.timeZone, inputs.calendars, inputs.resources])
    if (work?.of !== of) work = { of, is: Object.fromEntries(solver.atWork(inputs).map(({ by, hours }) => [nameOf(by), { 'at work': { list: hours.map(({ start, end }) => ({ from: say(start), to: say(end) })) } }])) }
    return work.is
  }
  /** What stands in the way, every condition as it is now, and when who is at work. */
  const found = (read: Read, said: Said, problems: readonly Problem[]): Variables => ({
    [read.engine]: { problems: problems.map(one => one.why), ready: said.inputs.jobs.length > 0 && !problems.some(one => one.stops) },
    ...Object.fromEntries([...said.holds].map(([name, holds]) => [name, { holds }])),
    ...atWork(said),
  })

  /** The try an option answers, while that try is there. */
  const lastingTry = (read: Read, option: string): string | null => { const name = wantedOf(read, option).answers; return name !== undefined && read.moves.includes(name) ? name : null }

  const compute = (to: number, read: Read): Computed => {
    const said = saidOf(read), moment = momentOf(said)
    // While time passes nobody has changed the schedule: only the hour it is planned from and its conditions can be otherwise.
    if (to > read.computedTo && last?.now === moment.now && last.holds === moment.holds) return {}
    const top = read.component(read.engine)!, options = optionsIn(read), shown = top.variables.shown as string | null | undefined, best = top.variables.best as string | null | undefined
    const gone = shown !== undefined && shown !== null && !options.includes(shown)
    const variables = changed(read, merged(found(read, said, [...problemsOf(said), ...triesOf(read, said).wrong]), {
      [read.engine]: { shown: gone ? null : shown ?? null, best: best !== undefined && best !== null && options.includes(best) ? best : null },
      ...Object.fromEntries(options.map(name => [name, { 'still holds': sameAs(wholeOf(read, name).inputs, said.inputs), answers: lastingTry(read, name) }])),
      ...(gone ? shownIn(read, []) : {}),
    }))
    last = moment
    return { variables }
  }

  const workOut = async (read: Read, sent: Named<Data>, tried: boolean): Promise<CarriedOut | Refusal> => {
    const said = saidOf(read), { tries, wrong } = triesOf(read, said), own = problemsOf(said), problems = [...own, ...wrong]
    // A try that is wrong stops only what would work it out.
    const byHand = Object.keys(sent).length > 0, stops = (byHand ? own : problems).filter(one => one.stops)
    if (said.inputs.jobs.length === 0) return no('there is no task in it', 'Take in a planning/task, in the schedule or in a scenario in it.')
    if (stops.length > 0) return no(stops.map(one => one.why).join(' '), 'Mend that first; "problems" of the schedule lists everything.')
    const { label: _label, ...asks } = sent, wanted: readonly Tried[] = byHand ? [{ 'requested with': asks, whatIf: whatIfOf(read, said, sent)! }] : tries
    // Tried, it says that it would be worked out: whoever wants to know what comes of it asks for it.
    if (tried) return { done: true, told: 'It can be worked out as it is.' }
    const loose = optionsIn(read).filter(name => (read.component(name)!.variables['held as'] ?? null) === null), wholes = new Map(loose.map(name => [name, wholeOf(read, name)])), fresh = [...wholes].filter(([, whole]) => sameAs(whole.inputs, said.inputs))
    const top = read.component(read.engine)!, before = top.variables['worked out at'] as string | null | undefined, seconds = top.parameters.seconds as number
    const worked = await solved(read, () => solver.workOut({ inputs: said.inputs, seconds, ...(wanted.length === 0 ? {} : { variants: wanted.map(one => one.whatIf) }), beside: byHand, before: fresh.map(([, { held }]) => held),
      ...(before === undefined || before === null ? {} : { worked: instantOf(before, 'worked out at') }) }))
    if (isRefusal(worked)) return worked
    const { options, best } = worked
    if (options.length === 0) return no('nothing was worked out', 'Ask again, or give it more seconds.')
    // An option that was there keeps its name; a new one gets the lowest number that is free.
    const names = new Map<string, string>(fresh.filter(([, { key }]) => options.some(one => one.key === key)).map(([name, { key }]) => [key, name]))
    const used = new Set([...names.values(), ...read.component(read.engine)!.contains.filter(name => !loose.includes(name))])
    for (const { key } of options) {
      if (names.has(key)) continue
      let n = 1
      while (used.has(`${read.engine}/option ${n}`)) n++
      names.set(key, `${read.engine}/option ${n}`), used.add(`${read.engine}/option ${n}`)
    }
    const wantedWith = ({ key, answers }: Option): Wanted => {
      // What was there before stays what it was, also where the same is requested again by hand.
      if (byHand && fresh.some(([, was]) => was.key === key)) return wantedOf(read, names.get(key)!)
      const { whatIf: _whatIf, ...asked } = answers === undefined ? ({} as Partial<Tried>) : wanted[answers]!
      return { ...asked, 'looked for': seconds }
    }
    const takesIn: { [name: string]: Use } = Object.fromEntries(options.map(one => [names.get(one.key)!.slice(read.engine.length + 1), useOf(said, one, one.key === best, wantedWith(one))]))
    const bestName = best === undefined ? null : names.get(best)!, was = top.variables.shown as string | null | undefined, stays = was !== undefined && was !== null && byHand && used.has(was) ? was : bestName
    const rows = options.find(one => names.get(one.key) === stays)
    const now = said.say(new Date(Date.parse(read.date!) + read.computedTo * 1000).toISOString())
    const heldRows = rows === undefined && stays !== null ? tasksOf(read, stays) : undefined
    return { done: true, takesOut: loose, takesIn, variables: merged(found(read, said, problems), { ...shownIn(read, rows === undefined ? heldRows ?? [] : toldOf(said, rows.rows)), [read.engine]: { best: bestName, shown: stays, 'worked out at': now } }),
      told: options.map(one => `${names.get(one.key)!}${one.key === best ? ', recommended' : ''}: ${one.label}. ${one.says}${inShort(said, one)}`).join('\n') }
  }

  const ofOption = async ({ component: name, action, with: sent }: Requested, read: Read): Promise<CarriedOut | Refusal> => {
    const { variables } = read.component(name)!, tasks = tasksOf(read, name), said = saidOf(read)
    const oneOf = (task: string): string => {
      if (!tasks.some(row => row.task === task)) throw new Error(`${task} is not in ${name}`)
      return keyIn(read.engine, task)
    }
    switch (action) {
      case 'show':
        if (variables.is !== 'fits') return no(`${name} has no hours to show: ${variables.is as string}`, 'Request "explain" of it, or show another.')
        return { done: true, variables: { ...shownIn(read, tasks), [read.engine]: { shown: name } } }
      case 'hold':
        if (typeof sent.as !== 'string' || sent.as === '') return no('"as" says the name it is held under', 'Send "as".')
        return { done: true, variables: { [name]: { 'held as': sent.as, 'held note': sent.note ?? null } } }
      case 'let go':
        if ((variables['held as'] ?? null) === null) return no(`${name} is not held`, 'Nothing is to be done.')
        return { done: true, variables: { [name]: { 'held as': null, 'held note': null } } }
      case 'compare': {
        const to = sent.to as string | undefined
        if (to === undefined || !optionsIn(read).includes(to)) return no(`${to ?? 'nothing'} is no option of this schedule`, `Send "to" as one of ${optionsIn(read).join(', ')}.`)
        const [here, there] = [variables.cost, read.component(to)!.variables.cost]
        return { done: true, tells: { ...otherwise(tasks, tasksOf(read, to)), ...(typeof here === 'number' && typeof there === 'number' ? { 'costs more by': here - there } : {}) } }
      }
      case 'explain': {
        const { held, inputs } = wholeOf(read, name), ask = sent.ask as Question
        if ((ask === 'why it cannot be done') === (variables.is === 'fits')) return no(`${name}: ${variables.is as string}`, variables.is === 'fits' ? 'Ask "what sets the finish" or "why it starts then".' : 'Ask "why it cannot be done".')
        if (ask === 'why it starts then' && sent.task === undefined) return no('"task" says which task is asked about', 'Send "task".')
        const task = sent.task === undefined ? {} : { task: oneOf(sent.task as string) }, explains = (): Promise<readonly string[]> => solver.explain({ inputs, held, ask, ...task })
        // Only for this one the solver tries something out, in a program.
        const list = ask === 'what sets the finish' ? await solved(read, explains) : await explains()
        return isRefusal(list) ? list : { done: true, tells: { list } }
      }
      case 'try': {
        if (variables.is !== 'fits') return no(`${name} has no hours to try it on`, 'Try it on an option that fits.')
        if (typeof sent.task !== 'string' || typeof sent.lasts !== 'number') return no('"task" and "lasts" say what is tried', 'Send both.')
        const key = oneOf(sent.task), lasts = sent.lasts, { held, inputs } = wholeOf(read, name), least = inputs.jobs.find(job => job.key === key)!.minimum?.value ?? 0
        if (lasts < least) return no(`${sent.task} must be given ${least} h at least`, `Try ${least} or more.`)
        const retimed = await solved(read, () => solver.retime({ held, inputs: { ...inputs, jobs: inputs.jobs.map(({ duration: { range: _range, ...duration }, ...job }) => ({ ...job, duration: job.key === key ? { ...duration, value: lasts } : { ...duration, ...(_range === undefined ? {} : { range: _range }) } })) } }))
        if (isRefusal(retimed)) return retimed
        const { rows, breaks } = retimed
        return { done: true, tells: { breaks, ...otherwise(toldOf(said, rows), tasks) } }
      }
      default: return no(`${name} has no action "${action}"`, 'Look at it: it says which it has.')
    }
  }
  return {
    compute: (to, read) => orRefuse(() => compute(to, read), MEND),
    carryOut: (request, read) => orRefuse(() => (request.component === read.engine ? workOut(read, request.with, request.tried === true) : ofOption(request, read)), 'Look at the schedule and ask again.'),
    end: () => solver.end(),
  }
}

export const engine: EngineCode = planningOver(solverForEngine)

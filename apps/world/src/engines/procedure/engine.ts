// A procedure: an engine that is worked through step by step. Whoever has the role does what a step says, marks it and confirms the
// step, and the procedure goes on by the way that was chosen. It reads what its checks are connected with, and orders nothing there.
// Everything it knows stands in variables, so after keep and after rest it goes on where it was.
import type { CarriedOut, Data, EngineCode, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import { type Here, allChecks, checkFault, checksOf, inside, openIn } from './checks.ts'

type Gave = { [name: string]: Named<Data> }
const refuse = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const last = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
/** So many steps one procedure has at most: each is laid beside all others. */
export const MOST_STEPS = 1_000
const stepsOf = (read: Read): readonly Here[] => inside(read, read.engine)
/** The step it is in, by its full name. */
const currentOf = (read: Read): string | undefined => (read.component(read.engine)!.variables.step as string | null | undefined) ?? undefined
const linesOf = (step: Here): readonly string[] => step.parameters.does as readonly string[]

/** Why a step leads nowhere as it is written, or undefined. */
const faultOf = (read: Read, step: Here, steps: readonly Here[]): string | undefined => {
  if (steps.some(other => other.name !== step.name && other.parameters.number === step.parameters.number)) return 'another step has the same number'
  for (const way of inside(read, step.name)) {
    const { to, ends, 'goes on in': other } = way.parameters
    if ([to !== undefined, ends === true, other !== ''].filter(Boolean).length > 1) return `the way ${last(way.name)} leads to more than one place`
    if (to !== undefined && !steps.some(one => one.name === to)) return `the way ${last(way.name)} leads to ${to as string}, which is no step of this procedure`
    for (const check of allChecks(read, way.name)) { const why = checkFault(read, check); if (why !== undefined) return `the check ${last(check.name)} of ${last(way.name)}: ${why}` }
  }
  return undefined
}

const FRESH = { 'over at': null, done: [], way: '', why: '', open: [], 'confirmed from': null } as const
/** The procedure is in this step from now on, or, with none, at its end. */
const goTo = (gave: Gave, read: Read, step: string | undefined, more: Named<Data> = {}): void => {
  const time = read.computedTo
  gave[read.engine] = step === undefined ? { progress: 'at its end', step: null, 'over at': time, ...more } : { ...gave[read.engine], progress: 'under way', step, ...more }
  if (step === undefined) return
  gave[step] = { ...FRESH, 'began at': time }
  Object.assign(gave, checksOf(read, step, time, true))
}

const begin = (read: Read, at: string): CarriedOut | Refusal => {
  const steps = stepsOf(read), first = at === '' ? steps[0] : steps.find(step => last(step.name) === at), { progress } = read.component(read.engine)!.variables
  if (progress === 'under way') return refuse('it is under way', 'Go on with the step it is in, or stop it first.')
  if (first === undefined) return at === '' ? refuse('it has no step', 'Take a step into it.') : refuse(`it has no step "${at}"`, `Its steps are ${steps.map(step => last(step.name)).join(', ')}.`)
  const gave: Gave = Object.fromEntries(steps.map(step => [step.name, { ...FRESH, 'began at': null }]))
  goTo(gave, read, first.name, { 'began at': read.computedTo, 'over at': null, 'goes on in': '', why: '' })
  return { done: true, told: `It is under way, in the step "${first.parameters.label as string}".`, variables: gave }
}
const mark = (step: Here, { line, done }: Named<Data>): CarriedOut | Refusal => {
  const lines = linesOf(step), was = step.variables.done as readonly number[]
  if (!lines[(line as number) - 1]) return refuse(`the step has no line ${line as number}`, lines.length === 0 ? 'Confirm the step.' : `Its lines are 1 to ${lines.length}.`)
  const now = done === false ? was.filter(one => one !== line) : [...new Set([...was, line as number])].sort((a, b) => a - b)
  return { done: true, variables: { [step.name]: { done: now } } }
}
const confirm = (read: Read, step: Here, sent: Named<Data>, from: string | undefined): CarriedOut | Refusal => {
  const ways = inside(read, step.name), way = ways.find(one => last(one.name) === sent.way), named = ways.map(one => `"${last(one.name)}" (${one.parameters.label as string})`).join(', ')
  if (way === undefined && ways.length > 0) return refuse(sent.way ? `the step has no way "${sent.way as string}"` : 'the step has more than one way on, or one that is to be chosen', `Say the way: ${named}.`)
  if (way === undefined && sent.way) return refuse('the step has no ways to choose from', 'Confirm it without a way.')
  const done = step.variables.done as readonly number[], met = way?.variables.met, why = (sent.why as string | undefined ?? '').trim()
  const open = [...linesOf(step).flatMap((line, i) => (done.includes(i + 1) ? [] : [`not marked: ${line}`])),
    ...(way === undefined || met === 'yes' || met === 'not checked' ? [] : openIn(read, way.name))]
  if (open.length > 0 && why === '') return refuse(`something is open: ${open.join('; ')}`, 'Do it, or say under "why" why the step is confirmed all the same.')
  const { to, ends, 'goes on in': other } = way?.parameters ?? {}, steps = stepsOf(read), time = read.computedTo
  const next = ends === true || (other !== undefined && other !== '') ? undefined : (to as string | undefined) ?? steps[steps.findIndex(one => one.name === step.name) + 1]?.name
  const gave: Gave = { [step.name]: { 'over at': time, way: way === undefined ? '' : last(way.name), why, open, 'confirmed from': from ?? null } }
  // A way may lead back, to the step itself too: that step begins anew, and what was done in it before is in the lines of the session.
  goTo(gave, read, next, { 'goes on in': other ?? '' })
  const told = next !== undefined ? `Confirmed. The next step: ${read.component(next)!.parameters.label as string}.` : other ? `Confirmed. Go on in: ${other as string}.` : 'Confirmed. The procedure is at its end.'
  return { done: true, told, variables: gave }
}

export const engine: EngineCode = () => ({
  compute: (to, read) => {
    if (to === read.computedTo) {
      const steps = stepsOf(read)
      if (steps.length > MOST_STEPS) return refuse(`it has ${steps.length} steps, and one procedure has ${MOST_STEPS} at most`, 'Take some out, or make several procedures of it.')
      for (const step of steps) { const why = faultOf(read, step, steps); if (why !== undefined) return refuse(`the step ${last(step.name)} cannot be worked through as it is written: ${why}`, 'Look at the definitions tools/procedure/step, way and check: they say what each parameter is.') }
      const now = currentOf(read)
      if (now !== undefined && !steps.some(step => step.name === now)) return refuse(`it is in the step ${last(now)}`, 'Confirm that step or stop the procedure, and take it out then.')
    }
    const step = currentOf(read)
    return step === undefined ? {} : { variables: checksOf(read, step, to) }
  },
  carryOut: ({ component, action, with: sent, from }: Requested, read) => {
    if (action === 'begin') return begin(read, (sent.at as string | undefined) ?? '')
    const now = currentOf(read)
    if (now === undefined) return refuse('the procedure is not under way', `Request begin of ${read.engine}.`)
    if (action === 'stop') return { done: true, variables: { [read.engine]: { progress: 'stopped', step: null, 'over at': read.computedTo, why: (sent.why as string | undefined) ?? '' } } }
    if (component !== now) return refuse('the procedure is not in this step', `It is in ${now}.`)
    const step = { name: now, ...read.component(now)! }
    return action === 'mark' ? mark(step, sent) : confirm(read, step, sent, from)
  },
})

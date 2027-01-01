// A guide: an engine that has taken a role and leads an agent through the steps it contains. Each step is a component; what the
// guide knows of it later it holds in that step's variables, so it goes on after keep and after rest exactly where it was.
// What it says now stands on its card, a component of its own: whoever is led sees the card and need not see the steps to come.

import { type CarriedOut, type Data, type EngineCode, type EngineRequest, type Named, type Read, type ReadComponent, scenarioOf } from '@leitbild/scenario'
import { NO_ROLE, fromRole, halfSaid, notSent, requestIn, roleOf } from '../moment/requesting.ts'

type Here = ReadComponent & { readonly name: string }
type Gave = { readonly variables: { [name: string]: Named<Data> }; readonly requests: EngineRequest[] }

const COMPARE = ['at least', 'at most', 'is true', 'is text']
const list = (x: Data | undefined): readonly string[] => (x ?? []) as readonly string[]
const at = (read: Read, name: string): Here => ({ name, ...read.component(name)! })
const cardOf = (read: Read): string => `${read.engine}/card`
const byName = (a: Here, b: Here): number => (a.name < b.name ? -1 : 1)
const stepsOf = (read: Read): Here[] => read.moves.filter(name => scenarioOf(name) === read.engine && name !== cardOf(read)).map(name => at(read, name))
  .sort((a, b) => (a.parameters.number as number) - (b.parameters.number as number) || byName(a, b))
/** The step the guide is in: one that began and is not over. */
const currentOf = (read: Read): Here | undefined => stepsOf(read).find(step => step.variables['began at'] !== undefined && step.variables['over at'] === undefined)

const waits = ({ parameters: said }: Here): boolean => said.time !== undefined || said.until !== undefined || said.request !== undefined
/** Why a step can never be over as it is written, or undefined. Whether its names lead anywhere, the session has checked (11). */
const fault = (step: Here): string | undefined => {
  const said = step.parameters, compares = COMPARE.some(word => said[word] !== undefined), choices = list(said.choices)
  return (said.until !== undefined) !== compares ? `"until" and one of ${COMPARE.map(word => `"${word}"`).join(', ')} are said together`
    : said.until !== undefined && !(said.until as string).includes('.', (said.until as string).lastIndexOf('/') + 1) ? '"until" names a variable, as name.variable'
    : (said.request === undefined) !== (said['request of'] === undefined) ? '"request" and "request of" are said together'
    : choices.length > 0 && !choices.includes(said.right as string) ? 'none of its choices is the one under "right"'
    : choices.length > 0 && waits(step) ? 'it waits for an answer and for something else' : undefined
}
/** Whether all a step waits for is so. */
const isSo = (step: Here, read: Read, to: number, requested: boolean): boolean => {
  const said = step.parameters, until = said.until as string | undefined, dot = until?.lastIndexOf('.') ?? 0
  if (said.time !== undefined && to < (said.time as number)) return false
  if (said.request !== undefined && !requested) return false
  if (until === undefined) return true
  const is = read.component(until.slice(0, dot))?.variables[until.slice(dot + 1)], least = said['at least'], most = said['at most']
  return is !== undefined && (least === undefined || (is as number) >= (least as number)) && (most === undefined || (is as number) <= (most as number))
    && (said['is true'] === undefined || is === said['is true']) && (said['is text'] === undefined || is === said['is text'])
}

/** Requests what a step contains for `when`, where its time has come and it was not requested yet. */
const requests = (gave: Gave, read: Read, step: Here, whens: readonly string[], passed: number, role: string): void => {
  for (const one of step.contains.map(name => at(read, name)).sort(byName)) {
    const sent = requestIn(one.parameters, role)
    if (sent === undefined || one.variables['came at'] !== undefined || !whens.includes(one.parameters.when as string)) continue
    if (one.parameters.when !== 'ends' && passed < (one.parameters.after as number)) continue
    gave.variables[one.name] = { 'came at': (step.variables['began at'] as number | undefined ?? read.computedTo) + passed }
    gave.requests.push(sent)
  }
}
const begins = (gave: Gave, read: Read, step: Here | undefined, now: number, role: string): void => {
  const said = step?.parameters ?? {}, choices = list(said.choices)
  gave.variables[cardOf(read)] = {
    step: step === undefined ? '' : step.name.slice(read.engine.length + 1), label: said.label ?? '', say: said.say ?? '', offers: said.offers ?? '',
    show: list(said.show), choices, 'not right': [],
    'left by go on': step !== undefined && choices.length === 0 && !waits(step), ended: step === undefined,
  }
  if (step === undefined) return
  gave.variables[step.name] = { 'began at': now }
  requests(gave, read, { ...step, variables: { 'began at': now } }, ['begins'], 0, role)
}
const ends = (gave: Gave, read: Read, step: Here, now: number, role: string): void => {
  gave.variables[step.name] = { ...gave.variables[step.name], 'over at': now }
  requests(gave, read, step, ['ends'], now - (step.variables['began at'] as number), role)
  begins(gave, read, stepsOf(read).find(one => one.variables['began at'] === undefined), now, role)
}

export const engine: EngineCode = () => {
  /** What it gives is written with the role taken first where it requests something. */
  const given = (gave: Gave, read: Read, role: string): Gave => ({ ...gave, requests: [...fromRole(read, role, gave.requests)] })
  return {
    compute: (to, read) => {
      // Asked at once after a change, it refuses a step that could never be over as it is written (36).
      if (to === read.computedTo) for (const step of stepsOf(read)) {
        const why = fault(step) ?? step.contains.map(name => { const said = read.component(name)!.parameters; return halfSaid(said) ?? notSent(said, read) }).find(not => not !== undefined)
        if (why !== undefined) return { done: false, why: `the step ${step.name} cannot be over as it is written: ${why}`, instead: 'A look at the definition tools/guide/step says what each parameter is.' }
      }
      const own = read.component(read.engine)!, role = roleOf(read), gave: Gave = { variables: {}, requests: [] }, step = currentOf(read)
      if (role === undefined) return NO_ROLE
      const heard = read.requested.slice(own.variables['read before'] as number)
      if (own.variables['read before'] !== 0) gave.variables[read.engine] = { 'read before': 0 }
      if (step === undefined) {
        const next = stepsOf(read).find(one => one.variables['began at'] === undefined)
        if (next !== undefined || read.component(cardOf(read))!.variables.ended !== true) begins(gave, read, next, to, role)
        return given(gave, read, role)
      }
      const said = step.parameters, of = said['request of'], from = said['request from'], leads = own.parameters.leads as string | undefined
      const led = leads !== undefined && read.component(leads)?.taken === true
      const requested = step.variables.requested === true
        || heard.some(one => one.done && one.component === of && one.action === said.request && (from === undefined || one.from === from))
      if (requested !== step.variables.requested) gave.variables[step.name] = { requested }
      requests(gave, read, step, led ? ['begins'] : ['begins', 'alone'], to - (step.variables['began at'] as number), role)
      if (!waits(step)) return given(gave, read, role)
      const before = step.variables['so since'] as number, since = !isSo(step, read, to, requested) ? -1 : before < 0 ? to : before
      if (since !== before) gave.variables[step.name] = { ...gave.variables[step.name], 'so since': since }
      if (since >= 0 && to - since >= (said.for as number)) ends(gave, read, step, to, role)
      return given(gave, read, role)
    },
    carryOut: ({ action, with: sent }, read) => {
      const step = currentOf(read), choices = list(step?.parameters.choices), choice = sent.choice as string
      const role = roleOf(read), card = cardOf(read)
      if (role === undefined) return NO_ROLE
      const over = (told: string): CarriedOut => {
        // What was requested up to now belongs to this step, and is read again when the guide next computes.
        const gave: Gave = { variables: { [read.engine]: { 'read before': read.requested.length } }, requests: [] }
        ends(gave, read, step!, read.computedTo, role)
        return { done: true, told, ...given(gave, read, role) }
      }
      if (action === 'go on')
        return step === undefined || waits(step) || choices.length > 0
          ? { done: false, why: 'this step is not left by go on', instead: 'Look at the card: it says what the step waits for.' } : over('The guide goes on.')
      if (!choices.includes(choice)) return { done: false, why: `"${choice}" is none of the choices`, instead: `The choices: ${choices.map(one => `"${one}"`).join(', ') || 'none now'}.` }
      if (choice === step!.parameters.right) return over('Right.')
      return { done: true, told: 'Not right.', variables: { [card]: { 'not right': [...new Set([...list(read.component(card)!.variables['not right']), choice])] } } }
    },
  }
}

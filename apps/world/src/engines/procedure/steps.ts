// The steps of a procedure as a page lists them all: which it is in, which are over, and where each way leads. Whoever reads ahead reads
// what the role sees, and requests nothing. Pure.
import type { Answer, Data } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { inside, namesFrom } from '../../views/scenario/shown.ts'
import { OPEN } from './checks.ts'

type All = ReadonlyMap<string, Held>
/** In the order of their numbers: what a procedure contains, or a step, or a way. */
export const inOrder = (held: Held, all: All): readonly Held[] =>
  [...inside(held, all)].sort((a, b) => Number(a.parameters?.number ?? 0) - Number(b.parameters?.number ?? 0) || (a.name < b.name ? -1 : 1))

/** What is still open in a step, by the engine's own rule (engine.ts): the lines that are not marked, `at` counting from 0, and whether what the way reads is not met. */
export const leftOpen = (step: Held, way: Held | undefined): { readonly lines: readonly { readonly at: number; readonly says: string }[]; readonly unmet: boolean } => {
  const done = (step.variables?.done ?? []) as readonly number[], met = way?.variables?.met
  return { lines: texts(step, 'does').flatMap((says, at) => (done.includes(at + 1) ? [] : [{ at, says }])), unmet: way !== undefined && met !== 'yes' && met !== 'not checked' }
}
/** Whether a step was not confirmed because something is open in it, and not for another reason, as an engine that stands. */
export const isForOpen = (answer: Answer): boolean => !answer.done && answer.because === 'engine' && answer.why.includes(OPEN)

export type WayOn = { readonly name: string; readonly label: string; readonly leads: string }
/** `is`: "now" is the step it is in, also where it came back to one that was over; `at`: when it was over last. */
export type StepSeen = { readonly name: string; readonly n: number; readonly label: string; readonly is: 'now' | 'over' | 'ahead'; readonly at?: number
  readonly cautions: readonly string[]; readonly does: readonly string[]; readonly otherwise: readonly string[]; readonly ways: readonly WayOn[] }

/** Lines that begin with a number of their own. */
export const areNumbered = (lines: readonly string[]): boolean => lines.every(line => /^\d+\. /.test(line))
const texts = (held: Held, name: string): readonly string[] => (held.parameters?.[name] ?? []) as readonly string[]
const said = (held: Held, name: string): string => String(held.parameters?.[name] ?? '')

/** Every step, with where its ways lead: as the engine goes on, by the step a way names, and without one to the next number. `step`: the
 *  one it is in, as the procedure says it. */
export const stepsSeen = (procedure: Held, step: Data | undefined, all: All): readonly StepSeen[] => {
  const steps = inOrder(procedure, all), now = namesFrom(procedure, step)[0]
  const called = (i: number): string => { const to = steps[i]; return to === undefined ? 'the procedure is at its end' : `step ${i + 1}: ${said(to, 'label')}` }
  return steps.map((one, i) => {
    const over = one.variables?.['over at'], isNow = one.name === now, ways = inOrder(one, all)
    const leads = (way: Held): string => {
      const other = said(way, 'goes on in'), to = namesFrom(way, way.parameters?.to)[0]
      return other !== '' ? `go on in ${other}` : way.parameters?.ends === true ? called(-1) : called(to === undefined ? i + 1 : steps.findIndex(({ name }) => name === to))
    }
    return {
      name: one.name, n: i + 1, label: said(one, 'label'), is: isNow ? 'now' : typeof over === 'number' ? 'over' : 'ahead', ...(typeof over === 'number' && !isNow ? { at: over } : {}),
      cautions: texts(one, 'cautions'), does: texts(one, 'does'), otherwise: texts(one, 'otherwise'),
      ways: ways.length > 0 ? ways.map(way => ({ name: way.name, label: said(way, 'label'), leads: leads(way) })) : [{ name: one.name, label: '', leads: called(i + 1) }],
    }
  })
}

// What an answer or a line says to a person, in the words of the page: components by their labels. Pure.
import { type Answer, type Data, type Named, fullName, isSessionAction, scenarioOf, sortOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { inWords, isLonLat, specOf } from '../visuals.ts'
import { type Definitions, calledIn, definitionOf } from './shown.ts'

/** The rule of a name of one part (forms 2), said beside each field where a person gives one: `isPart` holds it. */
export const NAME_IS = 'Small letters and digits, and between them single spaces or hyphens, as in: before the trip 2'

type Spoken = { readonly words: string } | undefined
/** The answer to an action of a component, with what changed said by labels: "Now: does “units on the way” (was “waits”), on the way
 *  Engine 1 (was not set)." The words of an engine, and those to a change of the scenario, stay as they are. */
export const inLabels = (answer: Answer, component: string, action: string, all: ReadonlyMap<string, Held>, definitions: Definitions): Answer => {
  const now = answer.done ? answer.now?.variables : undefined
  if (!answer.done || now === undefined || answer.told === undefined || isSessionAction(action)) return answer
  const [, before, is] = /^(Passed on as .*?\. )?(Now|It would be): /.exec(answer.told) ?? []
  if (is === undefined) return answer
  const was = (answer.was?.variables ?? {}) as Named<Data>, definition = definitionOf(all.get(component), definitions), around = scenarioOf(component) ?? '/'
  const label = (name: string): string | undefined => { const held = all.get(fullName(around, name) ?? ''); return held === undefined ? undefined : calledIn(held, definitionOf(held, definitions)) }
  /** Undefined: it is more than a few words say. */
  const said = (x: Data | undefined, variable: string): Spoken => {
    const spec = specOf(definition, variable), sort = spec && sortOf(spec), isName = sort === 'name' || (Array.isArray(sort) && sort[0] === 'name')
    const one = (y: Data): string | undefined => (typeof y === 'string' ? (isName || y.startsWith('/') ? label(y) ?? y : `“${y}”`)
      : typeof y === 'object' && y !== null && !isLonLat(y) ? undefined : inWords(y, spec?.unit))
    const words = Array.isArray(x) ? x.map(y => one(y as Data)) : [one(x ?? null)]
    return words.includes(undefined) ? undefined : { words: words.length === 0 ? 'none' : words.join(' and ') }
  }
  const told: string[] = [], more: string[] = []
  for (const [variable, x] of Object.entries(now as Named<Data>)) {
    const it = said(x, variable), old = said(was[variable], variable), called = specOf(definition, variable)?.label ?? variable
    if (it === undefined) more.push(called)
    else told.push(`${called} ${it.words}${old === undefined ? '' : ` (was ${old.words})`}`)
  }
  const also = more.length === 0 ? '' : told.length === 0 ? `${is === 'Now' ? 'Changed' : 'It would change'}: ${more.join(', ')}.` : ` Changed too: ${more.join(', ')}.`
  return { ...answer, told: `${before ?? ''}${told.length === 0 ? '' : `${is}: ${told.join(', ')}.`}${also}` }
}

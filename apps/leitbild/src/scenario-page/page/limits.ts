// Every limit that holds here, in one table: those of the server of the sessions, and those of the Host, which every page and every AI comes through.

import { type Answer, type ListedLimit, no } from '@leitbild/scenario'
import { bytesInWords, counted, numberInWords, secondsInWords } from './in-words.ts'

/** The Host's own, in the form in which a look at the limits is answered. `lettingIn`: where an agent is let in. */
export const limitsOfHost = async (ask: (address: string) => Promise<Response>, lettingIn: string): Promise<Answer> => {
  const told: unknown = await ask(`${lettingIn}/limits`).then(back => (back.ok ? back.json() : undefined)).catch(() => undefined)
  return Array.isArray(told) ? { done: true, seen: told } : no('server', 'The limits of the way to the server of the sessions did not come.', 'Load this page again in a while.')
}

export const valueInWords = ({ is, in: unit }: Pick<ListedLimit, 'is' | 'in'>): string => {
  if (is === 'off') return 'switched off'
  if (unit === 'bytes') return bytesInWords(is)
  if (unit === 'seconds') return secondsInWords(is)
  return unit === 'each' ? numberInWords(is) : counted(is, unit === 'signs' ? 'character' : 'time')
}

/** What a number that somebody writes is counted in. */
export const unitInWords = ({ in: unit }: Pick<ListedLimit, 'in'>): string => (unit === 'each' ? '' : unit === 'signs' ? 'characters' : unit)
/** What is said of a limit beside what it is now: that it is set, and what holds later. */
export const moreInWords = (limit: ListedLimit): readonly string[] => {
  const { in: unit, 'as built': built, 'next start': next } = limit
  return [...(next === undefined ? [] : [`${valueInWords({ is: next, in: unit })} once the server has started again`]), ...(built === undefined ? [] : [`set here; the program has ${valueInWords({ is: built, in: unit })}`])]
}

/** Who can change a limit, in the order in which they are told. */
const WHO: readonly { readonly by: ListedLimit['changed by']; readonly title: string; readonly means: string }[] = [
  { by: 'whoever runs the server', title: 'Whoever runs the server can change these', means: 'Each can be set to another number, and switched off unless it says otherwise.' },
  { by: 'a scenario', title: 'A scenario can set these lower', means: 'They hold for one session. The number here is the most a scenario may say. Whoever runs the server can set it to another, or switch it off.' },
  { by: 'the program', title: 'These are changed in the program alone', means: 'They fit the machine it runs on, or how it works inside.' },
]
export type LimitsBy = { readonly title: string; readonly means: string; readonly limits: readonly ListedLimit[] }
export const byWhom = (limits: readonly ListedLimit[]): readonly LimitsBy[] =>
  WHO.map(({ by, ...more }) => ({ ...more, limits: limits.filter(each => each['changed by'] === by) })).filter(each => each.limits.length > 0)

// What the page of a procedure says of a check that could read nothing: which variable is not set, why where that is told, and what that
// variable means, which says when it is not set (forms 3).
import type { Data } from '@leitbild/scenario'
import { asSentence, type Held } from '@leitbild/view'
import { type Definitions, definitionOf, namesFrom } from '../../../views/scenario/shown.ts'

export const unreadOf = (check: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): string | undefined => {
  const { 'cannot read': variable, because } = check.variables ?? {}
  if (typeof variable !== 'string') return undefined
  // Where the role does not see what is read, the check still says its variable and the reason.
  const from = all.get(namesFrom(check, check.connected as Data | undefined)[0] ?? ''), means = definitionOf(from, definitions)?.variables?.[variable]?.means
  return [asSentence(`${variable} is not set${typeof because === 'string' ? `: ${because}` : ''}`), ...(means === undefined ? [] : [asSentence(`What it means: ${means}`)])].join(' ')
}

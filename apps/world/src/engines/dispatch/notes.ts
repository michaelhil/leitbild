// What a card of the dispatch says of the last request made on it. What a request changed the card shows itself, so of that nothing is said;
// what is refused is said around the panel. Pure.
import type { Answer } from '@leitbild/scenario'
import { saidBy } from '@leitbild/view'
import type { Reach } from '../../views/panel.ts'

const WHAT_CHANGED = /^(Passed on as .*?\. )?(Now|It would be|Changed|It would change): /
/** The words an engine told itself, as "A4 is already stopped.": without them a press that changes nothing would show nothing. */
export const noteOf = (answer: Answer): string => (answer.done && answer.told !== undefined && !WHAT_CHANGED.test(answer.told) ? answer.told : '')
/** Requests whose note is shown until the next one is made. */
export const noting = (request: Reach['request'], show: (note: string) => void): Reach['request'] => async (component, action, sent) => {
  show('')
  const answer = await request(component, action, sent)
  show(noteOf(answer))
  return answer
}
/** What an order that was only tried comes to, as the engine words it, or why it would be refused. */
export const checkedOf = (answer: Answer): string => (answer.done ? noteOf(answer) || 'It would be done.' : `It would be refused: ${saidBy(answer)}`)
export const takenBack = (labels: readonly string[]): string => (labels.length === 0 ? '' : `The last order to ${labels.join(', ')} was taken back.`)

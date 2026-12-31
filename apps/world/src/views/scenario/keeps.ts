// What a keep under a name was begun from (69): the session is asked, so that nobody's newer one is written over unseen.
import { type Line, readDefinitionName } from '@leitbild/scenario'
import { type InSession, seenIn } from '@leitbild/view'

const numberUnder = (as: string, name: unknown): number | undefined => {
  const read = typeof name === 'string' ? readDefinitionName(name) : undefined
  return read?.name === as ? read.number : undefined
}
/** The number under the name `as` that what is so now was begun from: the one this session kept last under it, as far as that line counts, or else the one
 *  its scenario `of` has under it. Undefined: from none that is known. */
export const begunFrom = (as: string, lines: readonly Line[], of: string | undefined, firstLine = 1): number | undefined => {
  const keeps = lines.findLast(({ n, component, action, with: sent, answer, tried, undone }) => n >= firstLine && component === '/' && action === 'keep' && sent?.as === as
    && answer?.done === true && tried === undefined && undone === undefined)
  if (keeps === undefined) return numberUnder(as, of)
  const seen = keeps.answer?.done ? keeps.answer.seen : undefined
  return numberUnder(as, Array.isArray(seen) ? seen[0]?.name : undefined)
}
/** The same, asked of the session: all it has written since it began is read, however many answers that takes. */
export const asksBegunFrom = async (session: Pick<InSession, 'look'>, from: string, as: string): Promise<number | undefined> => {
  const seen = seenIn(await session.look(from, { component: '/' }))
  if (seen === undefined) return undefined
  const firstLine = seen.session?.['first line'] ?? 1, lines: Line[] = []
  for (let since = firstLine - 1, after: string | undefined; ;) {
    const answer = await session.look(from, { component: '/', since, ...(after === undefined ? {} : { after }) })
    // Not all of it was told: what is not known is not said.
    if (!answer.done) return undefined
    lines.push(...answer.written ?? [])
    if (answer.cut === undefined) return begunFrom(as, lines, seen.of, firstLine)
    // What it contains is cut first, by a name; then the lines, by the number of the last one told.
    if (answer.written === undefined) after = answer.cut.after
    else since = Number(answer.cut.after)
  }
}

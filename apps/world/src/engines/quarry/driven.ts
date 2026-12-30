// Who drove a machine while a task ran, for the result of the task. The engine is told that a driver's role is taken and never by whom, so it is read
// from what the session wrote down: each "take" and "leave" of that role is a line with who requested it. Whom the session let go since nothing came
// from them has no such line: they are held to have stayed until another took the role, which only one has at once. Pure.
import type { Line } from '@leitbild/scenario'

/** The task is counted once a second, so for each time somebody had the role its count and the lines may differ by as much, s. */
const APART = 1
/** The names of those who had the role while the task ran, each once, in the order they came, as the role itself says who has taken it. `ended`: the time
 *  of the session at which it ended; `spent`: how long it had run then; `driven`: for how long the machine had a driver, as the task counted it. Undefined:
 *  the lines do not account for all of that, so somebody drove of whom nothing is known here. */
export const droveIn = (role: string, lines: readonly Line[], { ended, spent, driven }: { readonly ended: number; readonly spent: number; readonly driven: number }): readonly string[] | undefined => {
  const stays: { readonly who: string; readonly from: number; until: number }[] = []
  for (const { component, action, by, answer, tried, undone, time } of [...lines].sort((a, b) => a.n - b.n)) {
    if (component !== role || (action !== 'take' && action !== 'leave') || by === undefined || answer?.done !== true || tried === true || undone !== undefined) continue
    const last = stays.at(-1), open = last?.until === Infinity ? last : undefined
    // One who has it may take it again, as a page that is opened anew does.
    if (action === 'take' && open?.who === by) continue
    if (open !== undefined) open.until = time
    if (action === 'take') stays.push({ who: by, from: time, until: Infinity })
  }
  const drove = stays.map(({ who, from, until }) => ({ who, long: Math.min(until, ended) - Math.max(from, ended - spent) })).filter(({ long }) => long > 0)
  return drove.reduce((sum, { long }) => sum + long + APART, 0) < driven ? undefined : [...new Set(drove.map(({ who }) => who))]
}

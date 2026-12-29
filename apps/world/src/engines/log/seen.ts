// What the card of a log draws, worked out from the lines it wrote. No page and no session in it.
import { type Data, type Line, type Named, isIn } from '@leitbild/scenario'
import { type LooksAt, linesAbove, linesBack } from '../../views/display/earlier.ts'
import type { Course } from '../../views/course.ts'
import type { PanelGiven } from '../../views/panel.ts'
import { definitionOf } from '../../views/scenario/shown.ts'
import { specOf } from '../../views/visuals.ts'

/** A log writes a number at least once a minute, also where it does not change. Where it is silent for longer than this, in seconds, it did not write: nobody knows what was then. */
export const HOLDS = 90
const LENGTHS = [600, 3600] as const
/** How many seconds back may be drawn: no more than the log holds. */
export const lengthsOf = (back: Data | undefined): readonly number[] => {
  const most = typeof back === 'number' && back > 0 ? back : LENGTHS[1], some = LENGTHS.filter(one => one <= most)
  return some.length === 0 ? [most] : some
}

const scenarioIn = (log: string): string => log.slice(0, log.lastIndexOf('/') + 1)
/** What the numbers in those lines were, each variable for itself, in the order in which they were first written; and the variables that are no numbers. */
export const coursesIn = (lines: readonly Line[], log: string, { all, definitions }: Pick<PanelGiven, 'all' | 'definitions'>): { readonly courses: readonly Course[]; readonly others: readonly string[] } => {
  const found = new Map<string, { readonly name: string; readonly unit: string; readonly points: { at: number; is: number | null }[]; isOther: boolean }>(), around = scenarioIn(log)
  for (const { component, variables, time } of lines) for (const [variable, is] of Object.entries((variables ?? {}) as Named<Data>)) {
    const key = `${component}.${variable}`, name = `${component.startsWith(around) ? component.slice(around.length) : component}: ${variable}`
    const one = found.get(key) ?? { name, unit: specOf(definitionOf(all.get(component), definitions), variable)?.unit ?? '', points: [], isOther: false }
    // One that is not set for a time has none then. One that is never a number is no course.
    if (typeof is === 'number' || is === null) one.points.push({ at: time, is }); else one.isOther = true
    found.set(key, one)
  }
  const every = [...found.values()], isCourse = (one: (typeof every)[number]): boolean => !one.isOther && one.points.some(({ is }) => is !== null)
  return { courses: every.filter(isCourse), others: every.filter(one => !isCourse(one)).map(({ name }) => name) }
}

/** The lines of a log as a card holds them: read back once, and from then on only what is new. */
export type Kept = { readonly lines: readonly Line[]; /** Up to which number they are read. */ readonly n: number; /** Whether the last of them was read. */ readonly isWhole: boolean }
const own = (lines: readonly Line[], log: string): readonly Line[] => lines.filter(line => line.undone === undefined && line.action === undefined && line.variables !== undefined && !isIn(line.component, log))
/** Undefined: it was refused, or the way to the server is lost; what was held stays. */
export const readFrom = async (looks: LooksAt, log: string, seconds: number, had?: Kept): Promise<Kept | undefined> => {
  if (had === undefined) { const lines = await linesBack(looks, log, seconds); return { lines: own(lines, log), n: lines.at(-1)?.n ?? 0, isWhole: false } }
  const more = await linesAbove(looks, log, had.n)
  if (more === undefined) return undefined
  const last = more.lines.at(-1), lines = [...had.lines, ...own(more.lines, log)], from = (last?.time ?? lines.at(-1)?.time ?? 0) - seconds - HOLDS
  return { lines: lines.filter(({ time }) => time >= from), n: last?.n ?? had.n, isWhole: more.isWhole }
}

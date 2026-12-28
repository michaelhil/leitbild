// Marks that lie on each other on the map: they are set aside in a column under the place, each with its name beside it, so that each
// is seen and can be clicked. More than a few at one place are a count, which opens them. Pure: pixels in, pixels out, no map in it.
import type { Shown } from '../drawing.ts'

/** What a mark is called on the map: its label, else the last part of its name; and that it is off, while it is. */
export const nameOn = ({ name, follows: { label }, off }: Shown): string => `${typeof label === 'string' && label !== '' ? label : name.slice(name.lastIndexOf('/') + 1)}${off === undefined ? '' : `: ${off}`}`

/** A mark where it lies on the page, in pixels; `size`: how wide it is; `pointed`: something points at it, so it is never behind a count. */
export type Lies = { readonly name: string; readonly label: string; readonly x: number; readonly y: number; readonly size: number; readonly pointed: boolean }
/** Where it is drawn, counted from where it lies, and where its name stands; `none`: only while a hand is on it. */
export type Aside = { readonly by: readonly [x: number, y: number]; readonly label: 'above' | 'beside' | 'below' | 'none'; readonly away?: true }
/** Those behind one count, which is drawn at the place of the mark `at`, set aside too. */
export type Count = { readonly at: string; readonly by: readonly [x: number, y: number]; readonly names: readonly string[]; readonly open: boolean }

/** From one mark of a column to the next, and so many stand under each other before the next column begins. */
const ROW = 40, ROWS = 8
/** So many at one place are drawn before the rest is a count. */
const DRAWN = 6
/** About how wide a letter of a name is, and how high the name. */
const LETTER = 7, HIGH = 15
type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
const meet = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
const around = (x: number, y: number, size: number): Box => ({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 })
/** They lie on each other so far that the lower one is mostly covered. */
const isOn = (a: Lies, b: Lies): boolean => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < 0.3 * (a.size + b.size)
const nameBox = ({ x, y, size, label }: Lies, where: 'above' | 'beside' | 'below'): Box => {
  const wide = label.length * LETTER, half = size / 2 + 2
  return where === 'beside' ? { left: x + half, right: x + half + wide, top: y - HIGH / 2, bottom: y + HIGH / 2 }
    : { left: x - wide / 2, right: x + wide / 2, ...(where === 'above' ? { top: y - half - HIGH, bottom: y - half } : { top: y + half, bottom: y + half + HIGH }) }
}

type Column = { readonly marks: readonly Lies[]; readonly drawn: readonly Lies[]; readonly behind: readonly Lies[]; readonly isOpen: boolean }
const columnOf = (marks: readonly Lies[], open: ReadonlySet<string>): Column => {
  // The count is one row itself, so it never stands for a single mark.
  const all = marks.length <= DRAWN, behind = all ? [] : marks.filter((one, i) => i >= DRAWN - 1 && !one.pointed), isOpen = behind.some(({ name }) => open.has(name))
  return { marks, drawn: isOpen ? marks : marks.filter(one => !behind.includes(one)), behind, isOpen }
}
/** Where each row of a column is drawn; the first stands where it lies. */
const rowAt = ({ marks, drawn }: Column, i: number): readonly [number, number] => {
  const first = marks[0]!, wide = ROW + 12 + LETTER * Math.max(...drawn.map(({ label }) => label.length))
  return [first.x + Math.floor(i / ROWS) * wide, first.y + (i % ROWS) * ROW]
}
const boxesOf = (column: Column): readonly Box[] => column.marks.length === 1 ? [around(column.marks[0]!.x, column.marks[0]!.y, column.marks[0]!.size * 0.4)]
  : [...column.drawn, ...(column.behind.length > 0 ? [0] : [])].map((_, i) => around(...rowAt(column, i), 34))

/** `open`: the marks whose count was opened. */
export const fan = (all: readonly Lies[], open: ReadonlySet<string> = new Set()): { readonly marks: ReadonlyMap<string, Aside>; readonly counts: readonly Count[] } => {
  let columns: Column[] = []
  for (const one of all) {
    const i = columns.findIndex(({ marks }) => isOn(marks[0]!, one))
    if (i < 0) columns.push(columnOf([one], open)); else columns[i] = columnOf([...columns[i]!.marks, one], open)
  }
  // A column that would lie on another mark takes that one in; one that was opened lies over what is around it instead.
  for (let again = true; again;) {
    again = false
    for (const [i, column] of columns.entries()) {
      if (column.marks.length === 1 || column.isOpen) continue
      const boxes = boxesOf(column), met = columns.filter((other, j) => j !== i && !other.isOpen && boxesOf(other).some(box => boxes.some(own => meet(own, box))))
      if (met.length === 0) continue
      const together = columnOf([column, ...met].flatMap(({ marks }) => marks), open)
      columns = columns.flatMap(other => (other === column ? [together] : met.includes(other) ? [] : [other]))
      again = true
      break
    }
  }
  const marks = new Map<string, Aside>(), counts: Count[] = [], taken: Box[] = []
  for (const column of columns.filter(column => column.marks.length > 1)) {
    for (const [i, one] of column.drawn.entries()) {
      const [x, y] = rowAt(column, i)
      marks.set(one.name, { by: [x - one.x, y - one.y], label: 'beside' })
      taken.push(around(x, y, one.size), nameBox({ ...one, x, y }, 'beside'))
    }
    if (column.behind.length === 0) continue
    const first = column.marks[0]!, [x, y] = rowAt(column, column.drawn.length)
    counts.push({ at: first.name, by: [x - first.x, y - first.y], names: column.behind.map(({ name }) => name), open: column.isOpen })
    taken.push(around(x, y, 34))
    if (!column.isOpen) for (const { name } of column.behind) marks.set(name, { by: [0, 0], label: 'none', away: true })
  }
  const alone = columns.flatMap(({ marks }) => (marks.length === 1 ? [marks[0]!] : []))
  // What is pointed at has its name first.
  for (const one of [...alone].sort((a, b) => Number(b.pointed) - Number(a.pointed))) {
    const others = alone.filter(other => other !== one).map(other => around(other.x, other.y, other.size))
    const label = (['above', 'below', 'beside'] as const).find(where => { const box = nameBox(one, where); return ![...taken, ...others].some(other => meet(box, other)) }) ?? (one.pointed ? 'above' : 'none')
    marks.set(one.name, { by: [0, 0], label })
    if (label !== 'none') taken.push(nameBox(one, label))
  }
  return { marks, counts }
}

// Marks that lie on each other on the map: they are set aside in a column under the place, each with its name beside it, so that each
// is seen and can be clicked. More than a few at one place are a count, which opens them. On a small map a column goes up where there is no
// more room below, and no name lies over a mark or another name. Pure: pixels in, pixels out, no map in it.
import type { Shown } from '../drawing.ts'

/** What a mark is called on the map: its label, else the last part of its name; how long it needs until it is there; and that it is off, while it is. */
export const nameOn = ({ name, follows: { label }, off, arrivesIn }: Shown): string => `${typeof label === 'string' && label !== '' ? label : name.slice(name.lastIndexOf('/') + 1)}${arrivesIn === undefined ? '' : ` · ${arrivesIn}`}${off === undefined ? '' : `: ${off}`}`

/** A mark where it lies on the page, in pixels; `size`: how wide it is; `pointed`: something points at it, so it is never behind a count. */
export type Lies = { readonly name: string; readonly label: string; readonly x: number; readonly y: number; readonly size: number; readonly pointed: boolean }
/** `beside`: to the right of the mark. */
export type Where = 'above' | 'below' | 'beside' | 'left'
/** How large the map is, from its upper left corner, in pixels. */
export type Room = { readonly wide: number; readonly high: number }
/** Where it is drawn, counted from where it lies, and where its name stands; `none`: only while a hand is on it. */
export type Aside = { readonly by: readonly [x: number, y: number]; readonly label: Where | 'none'; readonly away?: true }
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
const nameBox = ({ x, y, size, label }: Lies, where: Where): Box => {
  const wide = label.length * LETTER, half = size / 2 + 2
  return where === 'beside' ? { left: x + half, right: x + half + wide, top: y - HIGH / 2, bottom: y + HIGH / 2 }
    : where === 'left' ? { left: x - half - wide, right: x - half, top: y - HIGH / 2, bottom: y + HIGH / 2 }
    : { left: x - wide / 2, right: x + wide / 2, ...(where === 'above' ? { top: y - half - HIGH, bottom: y - half } : { top: y + half, bottom: y + half + HIGH }) }
}

type Column = { readonly marks: readonly Lies[]; readonly drawn: readonly Lies[]; readonly behind: readonly Lies[]; readonly isOpen: boolean }
const columnOf = (marks: readonly Lies[], open: ReadonlySet<string>): Column => {
  // The count is one row itself, so it never stands for a single mark.
  const all = marks.length <= DRAWN, behind = all ? [] : marks.filter((one, i) => i >= DRAWN - 1 && !one.pointed), isOpen = behind.some(({ name }) => open.has(name))
  return { marks, drawn: isOpen ? marks : marks.filter(one => !behind.includes(one)), behind, isOpen }
}
const NOWHERE: Room = { wide: Infinity, high: Infinity }
const isIn = ({ x, y }: { readonly x: number; readonly y: number }, { wide, high }: Room): boolean => x >= 0 && y >= 0 && x <= wide && y <= high
/** The rows of a column that begins at `y`, in the order they are filled: down as far as the map goes, then up. */
const rowsFrom = (y: number, high: number): readonly number[] => {
  const down = Math.min(ROWS, Math.max(0, Math.floor((high - ROW / 2 - y) / ROW)) + 1), up = Math.min(ROWS - down, Math.max(0, Math.floor((y - ROW / 2) / ROW)))
  return [...Array.from({ length: down }, (_, i) => i), ...Array.from({ length: up }, (_, i) => -1 - i)]
}
/** Where each row of a column is drawn, the count last; the first stands where it lies. One that lies outside of the map keeps to no room. */
const rowsOf = ({ marks, drawn, behind }: Column, room: Room): readonly (readonly [x: number, y: number])[] => {
  const first = marks[0]!, { wide, high } = isIn(first, room) ? room : NOWHERE, rows = rowsFrom(first.y, high), count = drawn.length + (behind.length > 0 ? 1 : 0)
  const far = ROW + 12 + LETTER * Math.max(...drawn.map(({ label }) => label.length)), last = Math.floor((count - 1) / rows.length) * far
  const way = first.x + last > wide - ROW / 2 && first.x - last >= ROW / 2 ? -1 : 1
  return Array.from({ length: count }, (_, i) => [first.x + way * Math.floor(i / rows.length) * far, first.y + rows[i % rows.length]! * ROW])
}
const boxesOf = (column: Column, room: Room): readonly Box[] => column.marks.length === 1 ? [around(column.marks[0]!.x, column.marks[0]!.y, column.marks[0]!.size * 0.4)]
  : rowsOf(column, room).map(([x, y]) => around(x, y, 34))

/** `open`: the marks whose count was opened. */
export const fan = (all: readonly Lies[], open: ReadonlySet<string> = new Set(), room: Room = NOWHERE): { readonly marks: ReadonlyMap<string, Aside>; readonly counts: readonly Count[] } => {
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
      const boxes = boxesOf(column, room), met = columns.filter((other, j) => j !== i && !other.isOpen && boxesOf(other, room).some(box => boxes.some(own => meet(own, box))))
      if (met.length === 0) continue
      const together = columnOf([column, ...met].flatMap(({ marks }) => marks), open)
      columns = columns.flatMap(other => (other === column ? [together] : met.includes(other) ? [] : [other]))
      again = true
      break
    }
  }
  const marks = new Map<string, Aside>(), counts: Count[] = [], alone = columns.flatMap(({ marks }) => (marks.length === 1 ? [marks[0]!] : []))
  // All marks have their places first, so that no name lies over one.
  const stand = columns.filter(({ marks }) => marks.length > 1).map(column => ({ column, rows: rowsOf(column, room) }))
  const taken: Box[] = [...alone.map(({ x, y, size }) => around(x, y, size)), ...stand.flatMap(({ column, rows }) => rows.map(([x, y], i) => around(x, y, column.drawn[i]?.size ?? 34)))]
  /** The first of these places that is free. A name that must be seen has one in any case. */
  const nameAt = (one: Lies, places: readonly Where[], must: boolean): Where | 'none' => {
    const inside = isIn(one, room), isFree = (box: Box): boolean => !taken.some(other => meet(box, other)) && (!inside || (box.left >= 0 && box.top >= 0 && box.right <= room.wide && box.bottom <= room.high))
    const at = places.find(where => isFree(nameBox(one, where))) ?? (must ? places[0]! : 'none')
    if (at !== 'none') taken.push(nameBox(one, at))
    return at
  }
  // What was opened lies over what is around it, and is named first.
  for (const { column, rows } of [...stand].sort((a, b) => Number(b.column.isOpen) - Number(a.column.isOpen))) {
    const lie = column.drawn.map((one, i) => ({ one, now: { ...one, x: rows[i]![0], y: rows[i]![1] } }))
    // All names of a column stand on one side where they can.
    const right = lie.filter(({ now }) => !isIn(now, room) || nameBox(now, 'beside').right <= room.wide).length, places: readonly Where[] = right === lie.length ? ['beside', 'left'] : ['left', 'beside']
    for (const { one, now } of lie) marks.set(one.name, { by: [now.x - one.x, now.y - one.y], label: nameAt(now, places, one.pointed || column.isOpen) })
    if (column.behind.length === 0) continue
    const first = column.marks[0]!, [x, y] = rows[column.drawn.length]!
    counts.push({ at: first.name, by: [x - first.x, y - first.y], names: column.behind.map(({ name }) => name), open: column.isOpen })
    if (!column.isOpen) for (const { name } of column.behind) marks.set(name, { by: [0, 0], label: 'none', away: true })
  }
  // What is pointed at has its name first.
  for (const one of [...alone].sort((a, b) => Number(b.pointed) - Number(a.pointed))) marks.set(one.name, { by: [0, 0], label: nameAt(one, ['above', 'below', 'beside', 'left'], one.pointed) })
  return { marks, counts }
}

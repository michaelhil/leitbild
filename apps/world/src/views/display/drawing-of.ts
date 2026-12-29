// The drawing of a display, by today's drawing code from what was read. Pure, and only for the page that draws: the page of the session
// loads no drawing code.
import type { Observation } from '../../core/observation/model.ts'
import { itemText } from '../../features/displays/topology/layout.ts'
import { type FlowDrawing, flowDrawing } from '../../ui/embed/vignette/flow-symbols.ts'
import { isDifference, numberByUnit, numberIn, signOf } from './kelvin.ts'
import { sectionOf } from './messages.ts'
import { type Drawn, nothingAt } from './readings.ts'

/** Today's drawing code writes "?" for what is not set, and "RUN ?/2" for a group of which one is not. Here it is said as everywhere else.
 *  `nothing`: what is said instead, for a reading that is a number. */
const said = (text: string, nothing = 'not set'): string => (/\?\/\d+$/.test(text) ? 'not set' : text.replace(/(^|\s)\?$/, `$1${nothing}`))

export const drawingOf = (drawn: Drawn, readings: readonly Observation[]): FlowDrawing => {
  const drawing = flowDrawing(sectionOf(drawn), readings, [], false)
  /** Which readings of an item are a difference of temperatures, in the order it writes them. Today's code gave them the sign of degrees Celsius. */
  const differ = new Map(drawn.nodes.map(({ id, bindings }) => [id, itemText(bindings).readings.map(([first]) => first !== undefined && isDifference(first))]))
  const signed = (id: string, nth: number, text: string): string => (differ.get(id)?.[nth] === true ? text.replace(/ °C$/, ' K') : text)
  const read = new Map(readings.map(({ ref, value }) => [ref, value]))
  /** The readings of an item, each as it is read now: of those that are read in turn the widest whose flag holds, else the first. */
  const reads = new Map(drawn.nodes.map(({ id, bindings }) => [id, itemText(bindings).readings.map(turn => turn.findLast((one, i) => i > 0 && one.while !== undefined && read.get(one.while) === true) ?? turn[0])]))
  const nothing = (id: string, nth: number): string | undefined => { const one = reads.get(id)?.[nth]; return one && nothingAt(one) }
  /** Today's code writes a number by its unit. Where the display says how many digits it has, it is written with those. */
  const counted = (id: string, nth: number, text: string): string => {
    const one = reads.get(id)?.[nth], value = one && read.get(one.ref)
    if (one?.decimals === undefined || typeof value !== 'number') return text
    const sign = signOf(one), behind = sign === '' ? '' : ` ${sign}`, byUnit = `${numberByUnit(value, one)}${behind}`
    return text === byUnit || text.endsWith(` ${byUnit}`) ? `${text.slice(0, -byUnit.length)}${numberIn(value, one)}${behind}` : text
  }
  /** A title is the name, what the item says of itself, and last its readings. */
  const titled = <T extends { readonly id: string; readonly title: string }>(one: T): T => {
    const parts = one.title.split(' · '), before = parts.length - (differ.get(one.id)?.length ?? 0)
    return { ...one, title: parts.map((part, i) => (i === 0 ? part : counted(one.id, i - before, signed(one.id, i - before, said(part, nothing(one.id, i - before)))))).join(' · ') }
  }
  const lined = ({ id, lines }: FlowDrawing['texts'][number]) => {
    let nth = -1
    return lines.map(line => (line.kind === 'reading' ? { ...line, text: (nth += 1, counted(id, nth, signed(id, nth, said(line.text, nothing(id, nth))))) } : line.kind === 'word' ? { ...line, text: said(line.text) } : line))
  }
  return {
    ...drawing, devices: drawing.devices.map(titled), vessels: drawing.vessels.map(titled), buses: drawing.buses.map(titled),
    texts: drawing.texts.map(text => ({ ...titled(text), lines: lined(text) })),
  }
}

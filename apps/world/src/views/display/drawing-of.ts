// The drawing of a display, by today's drawing code from what was read. Pure, and only for the page that draws: the page of the session
// loads no drawing code.
import type { Observation } from '../../core/observation/model.ts'
import { itemText } from '../../features/displays/topology/layout.ts'
import { type FlowDrawing, flowDrawing } from '../../ui/embed/vignette/flow-symbols.ts'
import { isDifference } from './kelvin.ts'
import { sectionOf } from './messages.ts'
import type { Drawn } from './readings.ts'

/** Today's drawing code writes "?" for what is not set, and "RUN ?/2" for a group of which one is not. Here it is said as everywhere else. */
const said = (text: string): string => (/\?\/\d+$/.test(text) ? 'not set' : text.replace(/(^|\s)\?$/, '$1not set'))

export const drawingOf = (drawn: Drawn, readings: readonly Observation[]): FlowDrawing => {
  const drawing = flowDrawing(sectionOf(drawn), readings, [], false)
  /** Which readings of an item are a difference of temperatures, in the order it writes them. Today's code gave them the sign of degrees Celsius. */
  const differ = new Map(drawn.nodes.map(({ id, bindings }) => [id, itemText(bindings).readings.map(([first]) => first !== undefined && isDifference(first))]))
  const signed = (id: string, nth: number, text: string): string => (differ.get(id)?.[nth] === true ? text.replace(/ °C$/, ' K') : text)
  /** A title is the name, what the item says of itself, and last its readings. */
  const titled = <T extends { readonly id: string; readonly title: string }>(one: T): T => {
    const parts = one.title.split(' · '), before = parts.length - (differ.get(one.id)?.length ?? 0)
    return { ...one, title: parts.map((part, i) => (i === 0 ? part : signed(one.id, i - before, said(part)))).join(' · ') }
  }
  const lined = ({ id, lines }: FlowDrawing['texts'][number]) => {
    let nth = 0
    return lines.map(line => (line.kind === 'reading' ? { ...line, text: signed(id, nth++, said(line.text)) } : line.kind === 'word' ? { ...line, text: said(line.text) } : line))
  }
  return {
    ...drawing, devices: drawing.devices.map(titled), vessels: drawing.vessels.map(titled), buses: drawing.buses.map(titled),
    texts: drawing.texts.map(text => ({ ...titled(text), lines: lined(text) })),
  }
}

// The drawing of a display, by today's drawing code from what was read. Pure, and only for the page that draws: the page of the session
// loads no drawing code.
import type { Observation } from '../../core/observation/model.ts'
import { type FlowDrawing, flowDrawing } from '../../ui/embed/vignette/flow-symbols.ts'
import { sectionOf } from './messages.ts'
import type { Drawn } from './readings.ts'

/** Today's drawing code writes "?" for what is not set, and "RUN ?/2" for a group of which one is not. Here it is said as everywhere else. */
const said = (text: string): string => (/\?\/\d+$/.test(text) ? 'not set' : text.replace(/(^|\s)\?$/, '$1not set'))
const titled = <T extends { readonly title: string }>(one: T): T => ({ ...one, title: one.title.split(' · ').map((part, i) => (i === 0 ? part : said(part))).join(' · ') })

export const drawingOf = (drawn: Drawn, readings: readonly Observation[]): FlowDrawing => {
  const drawing = flowDrawing(sectionOf(drawn), readings, [], false)
  return {
    ...drawing, devices: drawing.devices.map(titled), vessels: drawing.vessels.map(titled), buses: drawing.buses.map(titled),
    texts: drawing.texts.map(text => ({ ...titled(text), lines: text.lines.map(line => (line.kind === 'word' || line.kind === 'reading' ? { ...line, text: said(line.text) } : line)) })),
  }
}

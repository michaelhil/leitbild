// The button in the control room that trips the reactor, as the card of its unit offers it. Pure.
import type { Held } from '@leitbild/view'

/** The trip button of a unit: it lies in the plant of the unit, which has one. Undefined: this page does not see it. */
export const tripButtonOf = (unit: Held, all: ReadonlyMap<string, Held>): Held | undefined =>
  unit.contains.flatMap(name => all.get(name)?.contains ?? []).map(name => all.get(name)).find(one => one?.of?.replace(/#\d+$/, '') === 'plant/manual-reactor-trip')

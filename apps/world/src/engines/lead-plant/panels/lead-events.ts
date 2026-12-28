// What an instructor can let happen to a lead-cooled unit, as the window shows it: the plant's own list (plugins/lfr-1/model.ts) in
// its groups, each fault with what takes it back beside it; and what was let happen so far, read from what was written down. Each
// event is an action of the component "lead-plant/events", by the event's own name. Pure.
import type { Line } from '@leitbild/scenario'
import { lfrEventGroups, lfrEvents, type LfrEvent } from '../../../plugins/lfr-1/model.ts'

const events: readonly LfrEvent[] = lfrEvents
export type EventRow = { readonly event: LfrEvent; /** What takes it back, where something does. */ readonly back: LfrEvent | undefined }
export type EventGroup = { readonly id: string; readonly title: string; readonly rows: readonly EventRow[] }
/** The groups in their order. What takes a fault back stands beside it and in no group of its own. */
export const EVENT_GROUPS: readonly EventGroup[] = Object.entries(lfrEventGroups).map(([id, title]) =>
  ({ id, title, rows: events.filter(({ group }) => group === id).map(event => ({ event, back: events.find(one => one.id === event.back) })) }))

export type Happened = { readonly n: number; readonly time: number; readonly label: string }
/** What was let happen, the latest first: the lines of this component's actions that were done and not only tried. `lines` is what
 *  the page was told was written down. */
export const happenedIn = (lines: readonly Line[], component: string): readonly Happened[] =>
  lines.flatMap(({ n, time, component: at, action, answer, tried }) => {
    const event = at === component && tried !== true && answer?.done !== false ? events.find(({ id }) => id === action) : undefined
    return event === undefined ? [] : [{ n, time, label: event.label }]
  }).sort((one, other) => other.n - one.n)

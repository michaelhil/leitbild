// Where everything stands in the picture of a schedule: hours as parts of its width, and bars that lie at the same hour under each
// other. Pure, and no law in it: every hour is one the engine told.

export type Span = { readonly left: number; readonly width: number }
export type Frame = { readonly from: number; readonly to: number }
/** Where these hours lie, in hundredths of the width; what is outside is cut off. */
export const spanOf = ({ from, to }: Frame, start: number, end: number): Span => {
  const at = (ms: number): number => Math.max(0, Math.min(100, (ms - from) / (to - from) * 100)), left = at(start)
  return { left, width: Math.max(0, at(end) - left) }
}
export const isIn = ({ from, to }: Frame, ms: number): boolean => ms >= from && ms <= to

/** Bars as they are drawn: each on the first line where no bar before it is still there. */
export const onLines = <T extends { readonly start: number; readonly end: number }>(bars: readonly T[]): { readonly bars: readonly (T & { readonly line: number })[]; readonly lines: number } => {
  const ends: number[] = []
  const placed = [...bars].sort((a, b) => a.start - b.start || a.end - b.end).map(bar => {
    const free = ends.findIndex(end => end <= bar.start), line = free < 0 ? ends.length : free
    ends[line] = bar.end
    return { ...bar, line }
  })
  return { bars: placed, lines: Math.max(1, ends.length) }
}

export type Tick = { readonly left: number; readonly label: string }
export type Axis = { readonly days: readonly (Span & { readonly label: string })[]; readonly hours: readonly Tick[] }
/** How far apart, in minutes, the hours may stand that are written. */
const APART = [5, 15, 30, 60, 120, 180, 360, 720] as const
/** The days and the hours over the picture, as a watch in that time zone shows them: about twelve hours are written at most. Past six
 *  days only the days are. */
export const axisOf = (frame: Frame, zone: string): Axis => {
  const say = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), day = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' })
  const long = frame.to - frame.from, apart = APART.find(minutes => long / (minutes * 60_000) <= 12), step = Math.min(apart ?? 60, 30) * 60_000
  const midnights: number[] = [], hours: Tick[] = []
  for (let at = Math.ceil(frame.from / step) * step; at < frame.to; at += step) {
    const label = say.format(at), [hour, minute] = label.split(':').map(Number) as [number, number]
    if (hour + minute === 0 && at > frame.from) midnights.push(at)
    if (apart !== undefined && (hour * 60 + minute) % apart === 0) hours.push({ left: spanOf(frame, at, at).left, label })
  }
  const starts = [frame.from, ...midnights], days = starts.map((start, i) => ({ ...spanOf(frame, start, starts[i + 1] ?? frame.to), label: day.format(start) }))
  // Where the days stand closer than their names are long, only some of them are named.
  const every = Math.ceil(days.length / 12)
  return { days: days.map((one, i) => (i % every === 0 ? one : { ...one, label: '' })), hours }
}

/** Says an hour as short as it can be said: the day and the hour in that time zone. */
export const sayer = (zone: string): ((said: string | number) => string) => {
  const say = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return said => say.format(typeof said === 'number' ? said : Date.parse(said)).replace(/,(?= \d\d:)/, '').replace(',', '')
}
/** Hours as they are said: "1.5 h", and days where there are many. */
export const inHours = (hours: number): string => { const h = Math.round(hours * 10) / 10; return h >= 72 ? `${Math.round(h / 2.4) / 10} days` : `${h} h` }

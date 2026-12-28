// Hours as whoever plans writes and reads them: a day and an hour with its offset, in the time zone of the schedule.

const FORM = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/
/** The same hour in UTC, as the solver reads it. */
export const instantOf = (said: string, where: string): string => {
  const ms = FORM.test(said) ? Date.parse(said) : NaN
  if (Number.isNaN(ms)) throw new Error(`${where}: "${said}" is no day and hour with its offset, such as "2026-11-18T07:00+01:00"`)
  return new Date(ms).toISOString()
}
/** How an hour is said in one time zone. */
export const sayer = (zone: string): ((instant: string) => string) => {
  const say = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' })
  return instant => {
    const part = Object.fromEntries(say.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]))
    return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}${part.second === '00' ? '' : `:${part.second}`}${part.timeZoneName === 'GMT' ? '+00:00' : part.timeZoneName!.slice(3)}`
  }
}
/** The hour a clock there shows, such as "2026-11-18T21:00", with its offset. An hour that night leaves out is the one an hour later. */
export const hourIn = (zone: string, clock: string): string => {
  const say = sayer(zone), shown = Date.parse(`${clock}Z`)
  let at = shown
  for (let i = 0; i < 2; i++) at = shown - (Date.parse(`${say(new Date(at).toISOString()).slice(0, 16)}Z`) - at)
  return say(new Date(at).toISOString())
}
export const hoursBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / 3_600_000

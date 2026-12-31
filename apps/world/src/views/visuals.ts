// How a view shows a component is said in its visuals, by the sort of view (109): this reads them, and says data as words.
// Every view uses it, a page as a text does.

import { type Data, type Definition, type Line, type SessionForm, type Spec, type Visual, endsOf, keptTime, realTimeInWords, same, timeInWords } from '@leitbild/scenario'
import { type Held, asSentence } from '@leitbild/view'

/** The visual of a definition for one sort of view. Undefined: the view shows what the component means (110). */
export const visualOf = (definition: Definition | undefined, sort: string): Visual | undefined =>
  definition?.visuals !== undefined && Object.hasOwn(definition.visuals, sort) ? definition.visuals[sort] : undefined

/** The sorts of visuals that the page with the map shows itself or lets sound, `text`, which is for a view in words, and `help`, whose glyphs belong to a control and are no view. */
const HERE: readonly string[] = ['map', 'panel', 'text', 'sound', 'help']
/** The other views that a definition has a visual for: a visual has the name of the view it is for. */
export const otherViews = (definition: Definition | undefined): readonly string[] => Object.keys(definition?.visuals ?? {}).filter(sort => !HERE.includes(sort))

const OPENS: { readonly [view: string]: string } = { '3d': 'Open in 3D', map: 'Open on the map', display: 'Open as a display', panel: 'Open its panel alone' }
/** What the button says that opens a component in another view. */
export const opensInWords = (view: string): string => (Object.hasOwn(OPENS, view) ? OPENS[view]! : `Open in “${view}”`)

/** Data of a component by the name of a variable or a parameter; `at` is where it is now, or else where it is put (12). */
export const dataOf = (held: Held, name: string): Data | undefined =>
  held.variables?.[name] ?? held.parameters?.[name] ?? (name === 'at' ? (held.at as Data | undefined) : undefined)
/** What the picture follows now: each name in the picture with the data of the variable or parameter that `shows` names. */
export const followed = (visual: Visual, held: Held): { readonly [name: string]: Data } =>
  Object.fromEntries(Object.entries((visual.shows ?? {}) as { readonly [name: string]: string }).flatMap(([name, of]) => {
    const data = dataOf(held, of)
    return data === undefined || data === null ? [] : [[name, data]]
  }))
/** What an action, data or a parameter is called where a person reads it: its label as that is written, or else its name, which begins with a large letter there. */
export const calledBy = (name: string, spec?: { readonly label?: string | undefined }): string => spec?.label ?? `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`
/** What an action is called on the card now, or undefined where it does not fit what the component does now: it would be refused, or change nothing.
 *  The visual `text` says it, the first that holds counts, and an action it does not name always fits. Where it says no `as`, it is `called` so:
 *
 *    "fits": {"sail": [{"when": {"does": ["lies"]}, "as": "Leave now"}, {"when": {"waits": ["here"]}, "as": "Sail on"}]}
 *
 *  Only what is offered depends on it: the engine decides what is done, and an AI requests an action by its name. */
export const calledNow = (visual: Visual | undefined, held: Held, action: string, called = action): string | undefined => {
  const fits = visual?.fits as { readonly [action: string]: readonly { readonly when?: { readonly [name: string]: readonly Data[] }; readonly as?: string }[] } | undefined
  if (fits === undefined || !Object.hasOwn(fits, action)) return called
  const now = fits[action]!.find(({ when = {} }) => Object.entries(when).every(([name, among]) => among.includes(dataOf(held, name) ?? null)))
  return now === undefined ? undefined : now.as ?? called
}
export const specOf = (definition: Definition | undefined, name: string): Spec | undefined => definition?.variables?.[name] ?? definition?.parameters?.[name]
/** What a row is called: a visual gives it a name of its own under `shows`, or leaves it that of the data, which then has its label. */
export const rowCalled = (definition: Definition | undefined, name: string, of: string): string => calledBy(name, name === of ? specOf(definition, of) : undefined)

/** The unit as a reader sees it. Data say a temperature in kelvin, and a reader sees degrees Celsius; a difference of two temperatures, dK in the
 *  scale of units, is seen in kelvin. */
const UNITS: { readonly [unit: string]: string } = { count: '', '1': '', K: '°C', dK: 'K' }
export const inUnit = (unit: string): string => UNITS[unit] ?? unit
const asSeen = (x: number, unit: string | undefined): number => (unit === 'K' ? x - 273.15 : x)
/** How many digits a visual says after the point, by the name under `shows`: `"decimals": {"frequency": 3}`, from 0 to 6 as in a row of a display.
 *  Not said: as many as `written` gives. What is no such number is refused with the definition (display/decimals.ts). */
export const decimalsOf = (visual: Visual | undefined, name: string): number | undefined => (visual?.decimals as { readonly [name: string]: number } | undefined)?.[name]
const written = (x: number, decimals?: number): string => decimals !== undefined ? x.toFixed(decimals) : String(Number(Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(Math.abs(x) >= 10 ? 1 : 2)))
export type LonLat = { readonly lon: number; readonly lat: number }
export const isLonLat = (x: unknown): x is LonLat => typeof x === 'object' && x !== null && typeof (x as LonLat).lon === 'number' && typeof (x as LonLat).lat === 'number'
/** One after the other: after a whole sentence comes the next one, after a word a comma. */
const listed = (words: readonly string[]): string => words.reduce((all, one) => `${all}${all.endsWith('.') ? '' : ','} ${one}`)
/** Data as words, with its unit. `decimals`: after the unit's own rule. What is not set is said so, and never as 0 (forms 3). */
export const inWords = (data: Data | undefined, unit?: string, decimals?: number): string => {
  if (data === undefined || data === null) return 'not set'
  if (typeof data === 'number') return unit === 'deg' ? `${written(data, decimals)}°` : `${written(asSeen(data, unit), decimals)} ${unit === undefined ? '' : UNITS[unit] ?? unit}`.trim()
  if (typeof data === 'boolean') return data ? 'yes' : 'no'
  if (typeof data === 'string') return data
  if (isLonLat(data)) return `${data.lat.toFixed(4)}° north, ${data.lon.toFixed(4)}° east`
  if (Array.isArray(data) && data.every(one => typeof one !== 'object' || one === null)) return data.length === 0 ? 'none' : `${listed(data.map(one => inWords(typeof one === 'number' ? asSeen(one, unit) : one as Data, undefined, decimals)))}${unit === undefined || UNITS[unit] === '' ? '' : ` ${UNITS[unit] ?? unit}`}`
  return JSON.stringify(data)
}
/** The words a definition has for data of a choice, or for no and yes: what choosing it does, so they stand where something is chosen and not where a row says how
 *  things are. Undefined: it has none; of a number between limits they are for its two ends, and say no number. */
export const choiceInWords = (spec: Spec | undefined, data: Data | undefined): string | undefined =>
  (spec?.says === undefined || (spec['one of'] === undefined && typeof data !== 'boolean') ? undefined : spec.says[(endsOf(spec) ?? []).findIndex(one => same(one, data))])

/** How long something takes, as a person says it: "40 s", "8 min". */
export const inMinutes = (seconds: number): string => (seconds < 90 ? `${Math.max(0, Math.round(seconds))} s` : `${Math.round(seconds / 60)} min`)

const scenarioOf = (name: string | undefined): string | undefined => name?.split('#')[0]
/** Of a line by which the session was set back to what it kept, or forward again: the time it went to, and the time it was (76). */
export const wentTo = ({ component, action, with: sent, answer, tried, time }: Line): { readonly to: number; readonly was: number } | undefined => {
  if (component !== '/' || action !== 'set' || typeof sent?.of !== 'string' || keptTime(sent.of) === undefined || answer?.done !== true || tried) return undefined
  const to = answer.now?.session?.time
  return to === undefined ? undefined : { to, was: answer.was?.session?.time ?? time }
}
/** Of a line by which nothing but the speed of the session was set, at "/" or from the component for it: that speed. */
export const speedSet = ({ component, action, with: sent = {}, answer, tried }: Line): number | undefined => {
  const session = sent.session as { readonly speed?: unknown } | null | undefined
  if (action === 'set speed' && answer?.done === true && !tried && Object.keys(sent).join() === 'speed' && typeof sent.speed === 'number') return sent.speed
  return component === '/' && action === 'set' && answer?.done === true && !tried && Object.keys(sent).join() === 'session' && Object.keys(session ?? {}).join() === 'speed' && typeof session?.speed === 'number' ? session.speed : undefined
}
/** When a line was written in real time, and under which release of the server. What is not known is said to be not recorded, and nothing is guessed.
 *  `releases`: what the session says of them; one from a development machine says no release. */
export const recordedInWords = (line: Pick<Line, 'n' | 'written at'>, releases: SessionForm['releases'] = []): string => {
  const at = line['written at'], release = releases.findLast(one => one['first line'] <= line.n)?.release
  return `${at === undefined ? 'real time not recorded' : realTimeInWords(at)}, ${release === undefined ? 'release not recorded' : `release ${release}`}`
}
/** One line as words (62, 67). What an agent sent stands as data; that the session was set back, or its speed set, is said as such (76). `now`: the time it
 *  is, so that a time of another day has its day. */
export const lineInWords = (line: Line, date?: string, now?: number): string => {
  const { by, from, action, with: sent = {}, answer } = line
  if (action === undefined) return `${line.component}: ${Object.entries(line.variables ?? {}).map(([name, data]) => `${name} ${inWords(data)}`).join(', ')}`
  const what = Object.keys(sent).length > 0 ? ` with ${JSON.stringify(sent)}` : '', who = [by, from === undefined ? undefined : `from ${from}`].filter(word => word !== undefined).join(' ')
  const isDone = answer?.done === true && line.tried === undefined
  const again = isDone && line.component === '/' && action === 'set' && Object.keys(sent).join() === 'of' && scenarioOf(answer.now?.of) !== undefined && scenarioOf(answer.now?.of) === scenarioOf(answer.was?.of)
  const setTo = isDone && line.component === '/' && action === 'set' && Object.keys(sent).join() === 'of' ? answer.now : undefined
  const went = wentTo(line), speed = speedSet(line), does = went !== undefined ? `went ${went.to > went.was ? 'forward again' : 'back'} to ${timeInWords(went.to, date, now)}` : again ? 'started again' : speed !== undefined ? (speed === 0 ? 'stands' : `speed × ${speed}`) : setTo?.of !== undefined && setTo.session?.time !== undefined ? `set to ${setTo.of}, at ${timeInWords(setTo.session.time, date, now)}` : `${action}${what}`
  const how = answer === undefined ? '' : answer.done ? (line.tried ? ' It was tried: it would be done.' : '') : ` ${line.tried ? 'It was tried. ' : ''}Refused: ${asSentence(answer.why)}`
  return `${line.component}: ${does}${who === '' ? '' : `, requested by ${who}`}.${how}`
}

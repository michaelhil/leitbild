import { units } from './graph.ts'
import { valueOf } from './values.ts'

// What an alarm says of equipment that the plant moves by itself. The alarm's own words are written once and stand for as long as the
// alarm does, so they can only say what holds in every case. Whether a valve is shut and a pump stands is read here, each time it is told:
// an order is not yet a valve that has shut, and one that sticks never does.

/** A reading of the unit; a state is 1 while it holds. */
type Read = (path: string) => number

/** The steam generator whose tube is broken: the plant shuts its feedwater and its steam and stops its lead pump. Its feedwater has two valves in a row; its steam has one, and that one can stick. */
const isolatedNow = (unit: number, read: Read): string => {
  const its = `Steam generator ${unit}`, feedShut = read(`SG${unit}.feedFlow`) === 0, steamShut = read(`SG${unit}.steamValvePosition`) === 0
  const pump = `lead pump ${unit} ${read(`LP${unit}.driven`) === 1 ? 'still runs' : 'is stopped'}`
  if (feedShut && steamShut) return `${its} is isolated: its feedwater and its steam are shut, and ${pump}. What still flows in the detail of the pair belongs to its other unit.`
  const feed = `Its feedwater ${feedShut ? 'is shut' : 'still flows'}, and ${pump}.`
  if (read(`SG${unit}.steamValveStuck`) !== 1) return `${its} is being isolated: ${steamShut ? 'its steam valve is shut' : 'its steam valve is on its way'}. ${feed}`
  return `${its} is not isolated: its steam valve is stuck and does not shut. ${feed} Steam from the main steam line goes on through the broken tube into the gas over the lead, for as long as that line has pressure. Have the valve freed and shut by hand, on the card Main steam or of its pair. It takes about ${valueOf('steamValveFreedMin')} minutes.`
}
const now: ReadonlyMap<string, (read: Read) => string> = new Map(units.map(unit => [`alarm-tube-broken-${unit}`, (read: Read) => isolatedNow(unit, read)] as const))
/** What an alarm or a trip says now: how its equipment stands, where the plant moves that by itself, and then its own words. */
export const saysNow = (ruleId: string, itsWords: string, read: Read): string => { const stands = now.get(ruleId); return stands === undefined ? itsWords : `${stands(read)} ${itsWords}` }

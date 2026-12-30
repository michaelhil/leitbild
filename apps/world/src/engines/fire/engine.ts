// The fires: the engine that lets fires grow, and shrink under water. The law is today's (plugins/fire/fires.ts), a second at a time;
// this file tells it which fires there are and which units stand at the call of each, as those components say it, and gives how each
// fire is as variables of the fire, and what was seen of it as a report. Whoever may not see a fire sees the reports only.
import type { Computed, Data, EngineCode, Named, Read, Refusal } from '@leitbild/scenario'
import { lighted, reported, stepped, withoutUnit, withUnit } from '../../plugins/fire/fires.ts'
import { isOver } from '../../plugins/fire/law/burning.ts'
import { type BurningFire, NOTHING } from '../../plugins/fire/model.ts'

const FIRE = 'fire/fire', REPORTS = 'fire/reports', CALL = 'dispatch/call', PROBE = 'weather/probe'
/** Seconds a fire may have burnt when it is lit, and that fires go on from what was kept of them: each is worked out one by one. */
const A_DAY = 86_400
/** Seconds of all fires together that are worked out at once for the time before now: what new fires have burnt when they are lit, and what fires go on from what was
 *  kept of them. A thousand fires that have burnt for 50 minutes. */
export const AT_ONCE = 3_000_000
type Fires = ReadonlyMap<string, BurningFire>
type Run = { readonly fires: Fires; readonly atS: number; readonly usedL: ReadonlyMap<string, number> }
const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
const texts = (x: Data | undefined): readonly string[] => (Array.isArray(x) ? x.map(String) : [])
const secondOf = (time: number): number => Math.floor(time + 1e-6)

/** What lights a fire, as its component says it. */
const litOf = (name: string, read: Read, seed: string): BurningFire | string => {
  const { parameters: { call, burns, hydrant, 'burning-for': already = 0 }, where } = read.component(name)!
  if (where === undefined || !('lon' in where)) return `${name}: it says no "lon" and "lat" where it is put`
  if (typeof call !== 'string' || read.component(call)?.ofs.includes(CALL) !== true) return `${name}: ${String(call)} is no call that is there`
  try {
    return lighted({ at: [where.lon, where.lat], call: lastOf(call), kind: burns as Parameters<typeof lighted>[0]['kind'], ...((already as number) > 0 ? { burningForS: already as number } : {}), ...(hydrant === undefined ? {} : { hydrantLPerMin: hydrant as number }) }, seed, secondOf(read.computedTo))
  } catch (fault) { return `${name}: ${(fault as Error).message}` }
}
/** The units that stand at the call of a fire, and those that went. What the units say is as of their last computing. */
const attended = (fire: BurningFire, name: string, read: Read): BurningFire => {
  const call = read.component(read.component(name)!.parameters.call as string), there = texts(call?.variables.there), now = secondOf(read.computedTo)
  const since = (unit: string): number => { const at = read.component(unit)?.variables.since; return typeof at === 'number' ? secondOf(at) : now }
  const came = there.flatMap(unit => { const here = read.component(unit); return here === undefined ? [] : [{ id: unit, label: String(here.parameters.label), unitType: lastOf(here.ofs[0]!), call: fire.call, sinceMs: since(unit) * 1_000 }] })
  const all = came.reduce((next, unit) => withUnit(next, unit, since(unit.id), now).fire, fire)
  return Object.keys(all.crews).filter(unit => !there.includes(unit)).reduce((next, unit) => withoutUnit(next, unit, since(unit), now).fire, all)
}
/** What the wind is at a fire: of a probe it contains, or that it or the engine is connected with. */
const windAt = (name: string, read: Read): Data | undefined => {
  const here = read.component(name)!, probe = [...here.contains, ...here.connected, ...read.component(read.engine)!.connected].map(one => read.component(one)).find(one => one?.ofs.includes(PROBE))
  const from = probe?.variables['wind-from']
  return typeof from === 'number' ? (from + 180) % 360 : undefined
}

export const engine: EngineCode = started => {
  const own = started.component(started.engine)!, seed = String(own.parameters.seed), kept = own.variables.kept as { readonly atS: number; readonly fires: Named<BurningFire> } | null | undefined
  if (kept && !(typeof kept.atS === 'number' && kept.atS >= started.computedTo - A_DAY)) return no('what was kept of its fires is of more than a day ago', 'Set "kept" to null: the fires are then lit anew.')
  const lit = new Map<string, Data>(), saidOf = (name: string, read: Read): Data => { const { call, burns, hydrant, 'burning-for': already } = read.component(name)!.parameters; return JSON.stringify([call, burns, hydrant, already]) }
  let run: Run = { fires: new Map(Object.entries(kept?.fires ?? {})), atS: kept?.atS ?? secondOf(started.computedTo), usedL: new Map() }
  /** The fires that were lit and are not held yet, by all that lights them: a fire follows from that alone, so it is worked out once while the time stands. */
  let fresh = new Map<string, BurningFire>()

  /** The fires as the components are now: new ones are lit, and those that were taken out are gone. */
  const asTheyAre = (read: Read): Fires | string => {
    const names = read.moves.filter(name => read.component(name)!.ofs.includes(FIRE)), next = new Map<string, BurningFire>(), calls = new Map<string, string>()
    if (String(read.component(read.engine)!.parameters.seed) !== seed) return 'the seed is read when the engine starts. Take it out, and take it in again'
    const now = secondOf(read.computedTo)
    let before = 0
    for (const name of names) {
      const burnt = run.fires.has(name) ? Math.max(0, now - run.atS) : (read.component(name)!.parameters['burning-for'] ?? 0) as number
      if (!(burnt >= 0 && burnt <= A_DAY)) return `${name}: "burning-for" is from 0 to ${A_DAY} seconds, a day`
      before += burnt
    }
    if (before > AT_ONCE) return `the fires that are lit at once have burnt for ${Math.round(before)} seconds together, and ${AT_ONCE} are the most. Light fewer, let them have burnt for less, or let time pass before the next are lit`
    const litNow = new Map<string, BurningFire>()
    for (const name of names) {
      const has = run.fires.get(name), call = String(read.component(name)!.parameters.call), other = calls.get(call)
      if (other !== undefined) return `${name}: ${call} has the fire ${other} already, and a call has one`
      calls.set(call, name)
      if (has !== undefined && lit.has(name) && lit.get(name) !== saidOf(name, read)) return `${name} burns as it was lit. Take it out, and light another`
      const by = has === undefined ? JSON.stringify([name, saidOf(name, read), read.component(name)!.where, now]) : '', fire = has ?? fresh.get(by) ?? litOf(name, read, seed)
      if (typeof fire === 'string') return fire
      if (has === undefined) litNow.set(by, fire)
      next.set(name, fire)
    }
    fresh = litNow
    return next
  }
  const variablesOf = ({ fires, usedL }: Run, read: Read): Named<Named<Data>> => {
    const told: { [name: string]: Named<Data> } = {}, list: Data[] = []
    for (const [name, { fire: { burning, water }, kind, report, at: [lon, lat] }] of fires) {
      const smoke = windAt(name, read), goes = smoke === undefined ? {} : { 'smoke goes to': smoke }
      told[name] = {
        heat: kind === NOTHING ? 0 : burning.nowKW, burnt: burning.burntMJ * 1_000, area: burning.areaM2, 'water-flowing': (usedL.get(name) ?? 0) * 60, 'water-left': water.tankL, stage: burning.stage, ...goes,
      }
      if (report === undefined) continue
      const { call } = read.component(name)!.parameters, { atS, ...said } = report
      list.push({ call: call as string, label: String(read.component(call as string)?.parameters.label ?? lastOf(name)), lon, lat, symbol: 'flame', ...said, time: atS, ...goes })
    }
    for (const name of read.moves) if (read.component(name)!.ofs.includes(REPORTS)) told[name] = { reports: { list } }
    return told
  }

  const compute = (to: number, read: Read): Computed | Refusal => {
    const fires = asTheyAre(read)
    if (typeof fires === 'string') return no(fires)
    // The components were changed, and the session may still take that back: a new fire is not held yet.
    if (to === read.computedTo) return { variables: variablesOf({ ...run, fires }, read) }
    const now = new Map([...fires].map(([name, fire]) => [name, attended(fire, name, read)] as const)), usedL = new Map<string, number>(), until = secondOf(to)
    lit.clear()
    for (const name of now.keys()) lit.set(name, saidOf(name, read))
    for (const [name, attendedNow] of now) {
      let fire = attendedNow
      for (let s = run.atS + 1; s <= until; s++) {
        if (!isOver(fire.fire.burning.stage)) { const step = stepped(fire, s); fire = step.fire, usedL.set(name, step.usedL) }
        else usedL.set(name, 0)
        fire = reported(fire, s)
      }
      // Within a second nothing is computed, and the water flows as it did.
      if (until === run.atS) usedL.set(name, run.usedL.get(name) ?? 0)
      now.set(name, fire)
    }
    run = { fires: now, atS: until, usedL }
    return { variables: { ...variablesOf(run, read), ...(read.component(read.engine)!.variables.kept ? { [read.engine]: { kept: null } } : {}) } }
  }
  const first = asTheyAre(started)
  if (typeof first === 'string') return no(first)
  return {
    compute,
    carries: read => { const fires = asTheyAre(read); return { [read.engine]: { kept: JSON.parse(JSON.stringify({ atS: run.atS, fires: Object.fromEntries(typeof fires === 'string' ? run.fires : fires) })) as Data } } },
  }
}

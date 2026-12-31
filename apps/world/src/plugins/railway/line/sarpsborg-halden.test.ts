import { expect, test } from 'bun:test'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { kinds, regional } from '../engine/random-run.ts'
import { randomRuns } from '../engine/random-runs.ts'
import { beginRailway, createRailway } from '../../../engines/rail/laws/engine/railway.ts'
import { SAFETY_STRETCH } from '../../../engines/rail/laws/engine/network.ts'
import { networkOf } from '../../../engines/rail/laws/line/lines.ts'

const net = networkOf('sarpsborg-halden'), { line } = net

test('the stations lie as far apart as their kilometres say', () => {
  // Each station's own kilometre lies on its tracks, but for the little by which a map's lengths differ from the railway's.
  for (const s of line.stations) for (const t of line.tracks.filter(t => t.station === s.id && t.number !== undefined)) expect(s.km, t.id).toBeWithin(t.km - 0.06, t.km + t.lengthM / 1_000 + 0.06)
})
test('its tracks join where they are said to join', () => {
  const end = (id: string, last: boolean) => { const { shape } = net.track(id); return last ? shape.at(-1)! : shape[0]! }
  for (const p of line.points) {
    const at = end(p.stem, p.opens === 'down')
    for (const leg of [p.main, p.side]) expect(end(leg, p.opens === 'up').slice(0, 2), `${p.id} to ${leg}`).toEqual(at.slice(0, 2))
  }
})
test('no train that waits at a signal stands on a level crossing', () => {
  for (const s of line.signals.filter(s => s.kind === 'entry')) for (const c of line.crossings.filter(c => c.track === s.track)) {
    const behind = s.direction === 'down' ? s.at - c.at : c.at - s.at
    expect(behind > -15 && behind < 150, `${c.label} behind ${s.label}`).toBe(false)
  }
})
test('a driver at full power who heeds nothing stands within the safety stretch of every red signal', () => {
  const wrong: string[] = []
  let tried = 0
  for (const out of net.routes.filter(r => r.from.kind === 'exit')) for (const into of net.routes.filter(r => r.from.id === out.to.id)) {
    const r = createRailway(net, norway, kinds, beginRailway(net)), way = `${out.id}, ${into.id}`, back = out.direction === 'down' ? -20 : 20
    r.add({ id: 'S', kind: regional.id, direction: out.direction, comesAt: 0, comes: { track: out.from.track, at: out.from.at + back }, driver: 'hand' })
    r.ask(out.id, 'a'); r.ask(into.id, 'a'); tried++
    const S = r.state.trains['S']!
    let passedAt: number | undefined
    for (let k = 0; k < 9_000 && !(passedAt !== undefined && S.motion.speed === 0); k++) {
      if (S.motion.speed === 0 && S.stop.state === 'brakes') { r.setNotch('S', 0); r.releaseStop('S') }
      r.setNotch('S', 5); r.step()
      if (S.stop.past !== undefined) passedAt ??= S.motion.run
    }
    if (passedAt === undefined) wrong.push(`${way}: never came to ${into.to.label}`)
    else if (S.motion.run - passedAt > SAFETY_STRETCH || S.stuck !== undefined) wrong.push(`${way}: ${Math.round(S.motion.run - passedAt)} m past ${into.to.label}${S.stuck === undefined ? '' : `, into ${S.stuck}`}`)
  }
  expect(wrong).toEqual([])
  expect(tried).toBeGreaterThan(15)
}, 30_000)
test('the safety stretch behind a red signal is held until the train that comes to it stands', () => {
  const early: string[] = []
  let tried = 0
  for (const out of net.routes.filter(r => r.from.kind === 'exit')) for (const into of net.routes.filter(r => r.from.id === out.to.id && r.safety.sections.length > 0)) {
    const r = createRailway(net, norway, kinds, beginRailway(net)), back = out.direction === 'down' ? -20 : 20
    r.add({ id: 'S', kind: regional.id, direction: out.direction, comesAt: 0, comes: { track: out.from.track, at: out.from.at + back }, driver: 'automatic' })
    r.ask(out.id, 'a'); r.ask(into.id, 'a')
    const S = r.state.trains['S']!, { routes } = r.state.interlocking
    let came = false
    for (let k = 0; k < 12_000 && !(came && S.motion.speed === 0); k++) {
      r.step()
      came ||= routes[into.id]?.reached === into.sections.length - 1
      if (came && S.motion.speed > 0 && routes[into.id]?.safety !== true) { early.push(`${into.id}: still at ${S.motion.speed.toFixed(1)} m/s`); break }
    }
    if (came) tried++; else early.push(`${out.id}, ${into.id}: never came`)
    // Once it stands and its time is out, others may have the points.
    for (let k = 0; k < 1_200; k++) r.step()
    if (routes[into.id]?.safety === true) early.push(`${into.id}: held for ever`)
  }
  expect(early).toEqual([])
  expect(tried).toBeGreaterThan(10)
}, 30_000)
test('trains run on it at random and nothing goes wrong', () => {
  const { wrong, passed } = randomRuns(1, 5, 40, net)
  expect(wrong).toEqual([])
  expect(passed).toBeGreaterThan(15)
}, 30_000)

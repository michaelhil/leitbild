import { expect, test } from 'bun:test'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import type { Direction } from '../../../engines/rail/laws/line/schema.ts'
import { networkOf } from '../../../engines/rail/laws/line/lines.ts'
import { trainSettingsSchema, type TrainSettings } from '../../../engines/rail/laws/model.ts'
import { beginsAt } from '../../../engines/rail/laws/run/begins.ts'
import { createRun, type Run } from './run.ts'

const net = networkOf('sarpsborg-halden'), stations = net.line.stations
const NUMBERS = { length: 105.5, mass: 230, 'turning-parts': 1.05, power: 4_500, pull: 240, 'top-speed': 200, 'standing-drag': 1.5, 'rolling-drag': 0.013, 'air-drag': 0.00039, 'service-brake': 0.9, 'emergency-brake': 1.25, 'brake-build-up': 4.8, 'emergency-build-up': 2.8 }
const settings = (more: object): TrainSettings => trainSettingsSchema.parse({ ...NUMBERS, ...more })
const begin = (trains: Readonly<Record<string, object>>, name = 'run:begins'): Run => createRun(net, norway, Object.entries(trains).map(([id, more]) => ({ id, label: id, settings: settings(more) })), name)
const past = (station: string, direction: Direction, km?: number, speed?: number) => ({ direction, 'on-the-way': { past: station, ...(km === undefined ? {} : { km }), ...(speed === undefined ? {} : { speed }) } })
/** The kilometres past a station a train may begin at, as the refusal names them. */
const room = (station: string, direction: Direction): [number, number] => {
  try { beginsAt(net, 'T', settings(past(station, direction, 99))) } catch (error) { const m = /can begin ([\d.]+) to ([\d.]+) km/.exec(String(error)); if (m !== null) return [Number(m[1]), Number(m[2])] }
  throw new Error(`no room was named past ${station}`)
}

for (const direction of ['down', 'up'] as const) for (const station of direction === 'down' ? stations.slice(0, -1) : stations.slice(1)) test(`a train that has passed ${station.label} ${direction} runs from the first second, and on to the end by itself without a brake forced on it`, () => {
  const [least, most] = room(station.id, direction)
  for (const km of [undefined, least, (least + most) / 2, most]) {
    const run = begin({ T: past(station.id, direction, km === undefined ? km : Math.round(km * 10) / 10) }), { railway } = run, x = railway.state.trains.T!, first = x.motion.speed
    expect(railway.state.t).toBe(0); expect(x.stands).toBe('here')
    expect(first * 3.6).toBeWithin(20, railway.limit('T') + 0.001)
    // Nothing it could not have known makes it brake at once: whatever is ahead was there before.
    for (let n = 0; n < 50; n++) { run.step(); expect(first - x.motion.speed).toBeLessThan(5) }
    for (let n = 0; n < 15_000 && !(x.motion.speed === 0 && railway.state.t > 60_000); n++) run.step()
    expect(net.track(x.motion.head.track).station).toBe(direction === 'down' ? 'halden' : 'sarpsborg')
    expect(railway.state.incidents).toEqual([])
  }
})
test('its way is set and the crossings before it are shut when the run begins, near the next station too', () => {
  const run = begin({ T: past('skjeberg', 'down', room('skjeberg', 'down')[1]) }), { railway } = run
  expect(railway.aspect('ingedal-a')).not.toBe('stop')
  expect(railway.state.trains.T!.told).toEqual({ signal: 'ingedal-a', aspect: 'proceed' })
  expect(run.record(0).every(entry => entry.t === 0)).toBe(true)
})
test('it runs no faster than asked, and never faster than the line allows', () => {
  const speed = (kmh: number): number => begin({ T: past('skjeberg', 'down', 1, kmh) }).railway.state.trains.T!.motion.speed * 3.6
  expect(speed(60)).toBeCloseTo(60, 5); expect(speed(300)).toBeLessThanOrEqual(130)
})
test('with another train in the way it begins so slow that it can stop, and nothing goes wrong', () => {
  const run = begin({ T: past('ingedal', 'down', room('ingedal', 'down')[1]), A: { direction: 'up', from: 'berg-1' }, B: { direction: 'up', from: 'berg-2' } }), { railway } = run
  expect(railway.aspect('berg-a')).toBe('stop')
  for (let n = 0; n < 3_000; n++) run.step()
  expect(railway.state.trains.T!.motion.speed).toBe(0); expect(railway.state.incidents).toEqual([])
})
test('a person who takes the seat of a running train has it as it runs, with the handle at rolling', () => {
  const run = begin({ T: past('skjeberg', 'down', 1) }), x = run.railway.state.trains.T!, before = x.motion.speed
  expect(run.order('seat.take', { seat: 'T', name: 'Kari', holder: 'mark-of-kari' }, 'person')).toBeUndefined()
  for (let n = 0; n < 30; n++) run.step()
  expect(x.driver).toBe('hand'); expect(x.notch).toBe(0); expect(before - x.motion.speed).toBeWithin(0, 1)
})
test('a run that is saved and taken up again goes on as it was, and does not begin again', () => {
  const run = begin({ T: past('skjeberg', 'down', 1) })
  for (let n = 0; n < 200; n++) run.step()
  const again = createRun(net, norway, [...run.trains.values()], 'run:begins', JSON.parse(JSON.stringify(run.save())))
  for (let n = 0; n < 200; n++) { run.step(); again.step() }
  expect(again.save()).toEqual(run.save())
})
test('what cannot be is refused in words that say what can', () => {
  const why = (more: object): string => { try { beginsAt(net, 'T', settings(more)); return 'nothing' } catch (error) { return (error as Error).message } }
  expect(why({ direction: 'down' })).toContain('say where it begins')
  expect(why({ ...past('skjeberg', 'down'), from: 'skjeberg-1' })).toContain('say where it begins')
  expect(why({ direction: 'down', from: 'skjeberg-ingedal' })).toContain('is no station track; a train begins standing on one of sarpsborg-1')
  expect(why(past('oslo', 'down'))).toContain('it has sarpsborg, skjeberg, ingedal, berg, halden')
  expect(why(past('halden', 'down'))).toContain('does not go on past Halden')
  expect(why(past('skjeberg', 'down', 0.1))).toContain('km past Skjeberg, not 0.1')
})

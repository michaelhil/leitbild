// The live-steam feedwater heater (src/common): its heat, tubes, walls, pipe, limits, plug and weights follow from one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf } from '../src/index.ts'

const lib = read([COMMON]), id = 'live-steam-feedwater-heater', STEEL = 7850, ZERO = 273.15
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const c = find(lib, id)!, tonnes = (v: { value?: unknown; unit?: string }) => ((v.value as number) ?? 0) * (v.unit === 't' ? 1000 : 1)
const kg = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => { const t = typeOf(lib, c, p)!; return [name, tonnes(resolve(lib, t, 'mass') as never) * ((resolve(lib, t, 'count').value as number) ?? 1)] }))
const outside = value('tube-outside') / 1000, inside = value('tube-inside') / 1000, bore = Math.PI / 4 * inside ** 2, ring = (a: number, b: number) => Math.PI / 4 * (a ** 2 - b ** 2)
/** Heat of water at these temperatures, 182 bar, and of the steam and what it leaves as, kJ/kg: tables of water and steam. */
const COLD = 1267, HOT = 1579, STEAM = 3378, DRAIN = 1634

test('the heat warms the water, and the steam brings it', () => {
  near(value('feed-flow') * (HOT - COLD) / 1000, value('heat'), 0.005)
  near(value('heat') * 1000 / (STEAM - DRAIN), value('steam-flow'), 0.02)
  near(value('steam-flow') / value('feed-flow'), 0.18, 0.02)
})
test('the surface follows from number, length and thickness of the tubes; one tube less is hardly less, a hundred less would only just do', () => {
  near(value('tubes') * value('tube-length') * Math.PI * outside, value('area'), 0.005)
  near(value('area') * (1 - 1 / value('tubes')), value('area-left'), 0.002)
  near(value('area') * (1 - 100 / value('tubes')), value('least-area'), 0.01)
})
test('how well heat passes: inside, wall, outside and allowance one after the other', () => near(1 / (outside / inside / 17900 + 7.7e-5 + 1 / 6000 + 3e-5), value('coefficient'), 0.02))
test('that surface and the shell\'s temperature give the heat', () => {
  const far = value('shell-temperature') - value('water-in-temperature'), close = value('shell-temperature') - value('water-out-temperature')
  // the plant takes the tubes in five steps, which asks for a degree more than this law of one step
  near(value('area') * value('coefficient') * (far - close) / Math.log(far / close) / 1e6, value('heat'), 0.08)
})
test('the water runs with 2 m/s', () => near(value('feed-flow') / 690 / (value('tubes') * bore), value('water-speed'), 0.03))
test('the walls carry their pressure with less than 140 MPa', () => {
  const t = value('shell-wall') / 1000, mean = value('shell-diameter') / 2000 - t / 2; near(value('safety-pressure') * mean / t, 131, 0.01)
  expect(value('water-pressure')).toBeGreaterThan(value('shell-pressure'))
})
test('the pipe hides the loss: between the time for its water alone and that with its steel, after the heater has cooled', () => {
  const water = value('pipe-water') / value('feed-flow'), steel = (value('pipe-water') * 5.9 + value('pipe-steel') * 1000 * 0.6) / 5.9 / value('feed-flow'), hidden = value('cold-at-generators') - value('cold-at-heater')
  expect(hidden).toBeGreaterThan(water); expect(hidden).toBeLessThan(steel + 3)
  expect(value('cold-at-half')).toBeGreaterThan(value('cold-at-generators'))
})
test('the temperatures stand in the order the lesson needs', () => {
  const order = ['water-without-heaters', 'water-in-temperature', 'cold-urgent', 'freezes-at', 'cold-notice', 'water-out-temperature', 'shell-temperature', 'steam-temperature'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(value('least-pressure')).toBeLessThan(value('steam-pressure')); 
  near(value('water-out-temperature') - ZERO, 340, 1e-6)
})
test('a leak, the plug and the cover from the pressures', () => {
  const speed = Math.sqrt(2 * 2.8e6 / 615); near(0.61 * Math.PI / 4 * 0.003 ** 2 * 615 * speed, value('small-leak'), 0.05)
  near(0.61 * bore * 615 * speed + bore * 615 * speed / Math.sqrt(19), value('broken-tube-flow'), 0.05)
  expect(value('relief-flow')).toBeGreaterThan(value('broken-tube-flow') * 1.5)
  near(value('water-pressure') * 1e6 * bore / 1000, value('plug-push'), 0.03); expect(value('plug-pull')).toBeGreaterThan(value('plug-push') * 1.3)
  near(value('water-pressure') * 1000 * Math.PI * 0.25 ** 2, value('cover-force'), 0.03)
})
test('weight: the tubes from their size, the plate with its holes, and the parts add up to the whole', () => {
  near(value('tubes') * value('tube-length') * ring(outside, inside) * STEEL, kg['tube-bundle']!, 0.01)
  near((Math.PI * 0.53 ** 2 - value('tubes') * 2 * Math.PI * 0.008 ** 2) * 0.3 * STEEL, kg['tube-plate']!, 0.01)
  near(Object.values(kg).reduce((a, b) => a + b, 0), value('mass') * 1000, 0.05)
  near(6.7 * 0.013 * 320, value('grows'), 0.03)
})

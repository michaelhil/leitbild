// The fuel assembly in lead (src/common): sizes, weight, what the lead lifts and where it stops, and the heat in the flask follow from one another.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-core-assembly', G = 9.81
const value = (name: string, part?: string) => resolve(lib, part ? `${id}/${part}` : id, name).value as number
const near = (a: number, b: number, by: number) => expect(a, `${a} against ${b}`).toBeWithin(b - by, b + by + 1e-9)
/** kg/m3 at this many °C. */
const lead = (C: number) => 11441 - 1.2795 * (C + 273.15), flat = Math.sqrt(3) / 2
const round = (mm: number) => Math.PI / 4 * mm ** 2, wall = 3.5, inside = value('across-flats') - 2 * wall

test('the rods fill the can: fourteen rows, a rod, and 2 mm of room on each side', () => {
  near(14 * value('rod-pitch') * flat + value('rod-diameter') + 4, inside, .1); near(value('place-pitch') - value('across-flats'), 4, .001)
  expect(1 + 3 * 7 * 8).toBe(value('rods-in-one'))
})
test('the fuel of 84 assemblies is the 24 tonnes of the plant, at 95 % of full density', () => {
  near(24000 / value('assemblies'), value('fuel-mass'), .5); near(169 * round(12.6) * value('fuel-length') / 1e6 * 10960 * .95, value('fuel-mass'), 2)
})
test('it weighs what its parts weigh', () => near(['head', 'can', 'foot', 'strainer'].reduce((a, p) => a + value('mass', p), 5 * value('mass', 'grids') + 169 * value('mass', 'rods')), value('mass'), 3))
test('it floats: the lead it pushes aside is heavier than it is, by what the page says', () => {
  const rods = 169 * round(value('rod-diameter')) * 1.686 / 1e6, can = flat * (value('across-flats') ** 2 - inside ** 2) * 1.76 / 1e6
  near(rods * 1000, 43.9, .1); near(can * 1000, 4.6, .1); near((rods + can) * 1000 + 4, value('volume'), .2)
  const up = (C: number) => (value('volume') / 1000 * lead(C) - value('mass')) * G / 1000
  near(up(400), value('float-force'), .1); expect(up(390)).toBeGreaterThan(up(420)); expect(up(420)).toBeGreaterThan(0)
})
test('the rods float too, and the strainer lets through only what passes between them', () => {
  const one = (round(14) * 1.686 / 1e6 * lead(400) - value('mass', 'rods')) * G; near(one, 6.5, .1); near(169 * one / 1000, 1.1, .02)
  // holes of 4 mm in a net of 4.8, their middles within 57 mm; the ball that goes between three rods has a radius of 16/√3 - 7
  let n = 0; for (let i = -15; i <= 15; i++) for (let j = -30; j <= 30; j++) if (Math.hypot(4.8 * (i / 2 + j), 4.8 * i * flat) < 57) n++
  const open = n * round(4), bore = round(120), share = open / bore, speed = value('lead-flow') / value('assemblies') * value('hottest-share') / lead(420) / open * 1e6
  expect(n).toBe(511); near((round(2 * 59.7) - open) * 8 / 1e9 * 7700, value('mass', 'strainer'), .05); near(speed, value('strainer-speed'), .05); expect(4).toBeLessThan(2 * (16 / Math.sqrt(3) - 7))
  near((.5 * (1 - share) ** .75 + (1 - share) ** 2 + .05) * lead(420) * speed ** 2 / 2000, value('strainer-loss'), .7); expect(value('strainer-loss')).toBeLessThan(.3 * value('core-loss'))
  // 8 kg in the core: the worst foot takes one share, the others a third of one
  const here = value('slag-closes') / (1 + (value('assemblies') - 1) / 3); near(here, .28, .01); near(here / 5000 / bore * 1e9, 5, .2)
})
test('the flask weighs what its walls weigh, and with the blower on the rods stay far below 600', () => {
  near(Math.PI * ((.59 ** 2 - .19 ** 2) * 7.85 + (.69 ** 2 - .59 ** 2)) * 3.6, value('flask-mass'), 1.5)
  const kw = value('heat-then'), argon = value('flask-wall') + kw / (.52 * .08), skin = kw * 1000 * 1.4 / (169 * Math.PI * .014 * value('fuel-length')) / (5 * .036 / .0062)
  near(argon + skin, value('blown'), 5); expect(value('hot-in-flask')).toBeLessThan(873); expect(value('hot-in-flask') + 80).toBeGreaterThan(873)
})
test('pumps, latch and fingers: the latch holds what floats three times, and not the pumps', () => {
  const area = flat * value('across-flats') ** 2 / 1e6; near(value('core-loss') * area, value('pump-force'), .1); near(value('core-loss') * Math.PI * .072 ** 2, 1.3, .05)
  near(value('pump-force') * (value('pumps-after') / 100) ** 1.9, .15, .02)
  expect(value('latch-force')).toBeGreaterThan(3 * value('float-force')); expect(value('latch-force') - value('latch-force')! / 4).toBeGreaterThan(value('float-force') + .15); expect(value('latch-force')).toBeLessThan(value('float-force') + value('pump-force'))
})
test('it stops floating half a metre out of the lead', () => {
  // the head is 1.3 litres on 0.1 m; below it rods and can, 28.8 litres on each metre
  const needs = value('volume') - value('mass') / lead(400) * 1000; near(.105 + (needs - 1.3) / 28.8, value('hangs-from'), .06)
})
test('the lead between the rods', () => near((flat * inside ** 2 - 169 * round(14)) / 1e6 * 1.7 * lead(400), value('lead-inside'), 5))
test('the heat after 90 days, and how hot it gets in the flask', () => {
  // 0.1124 MW after 90 days by the plant's law of decay (Synergon's run repeats it)
  const kw = .1124e3 / value('assemblies') * value('hottest-share'); near(kw, value('heat-then'), .05)
  // the can shines on the walls, 0.6 of a black body both; inside, rods shine on each other and argon carries a little: 1 W/mK all in all
  const hot = (kw: number) => { const can = (kw * 1000 / (5.67e-8 * .43 * 6 * value('across-flats') / 1000 / Math.sqrt(3) * 1.7) + value('flask-wall') ** 4) ** .25, area = flat * (inside / 1000) ** 2; return can + 1.2 * kw * 1000 / (area * value('fuel-length')) * (area / Math.PI) / 4 / 1 }
  near(hot(kw), value('hot-in-flask'), 20); expect(hot(3.67)).toBeWithin(920, 1010)
})
test('the limits follow one another, and the lead stays liquid', () => {
  expect(value('slag-alarm')).toBeLessThan(value('slag-trip')); expect(value('clad-temperature')).toBeLessThan(value('clad-alarm')); expect(value('lead-freezes')).toBeLessThan(value('flask-wall')); expect(value('flask-wall')).toBeLessThan(value('standby-low'))
})

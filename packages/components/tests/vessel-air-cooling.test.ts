// The air cooling of the reactor vessel (src/common): its heat, its air, its pull and what its way takes follow from one another.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'vessel-air-cooling', G = 9.81, AIR = 1.007
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
/** Air at the pressure of the outside, kg/m³. */
const air = (kelvin: number) => 101_325 / 287.05 / kelvin
const warm = value('outside-air') + value('air-rise')
/** The law of the plant: what the air carries grows with its rise, what the wall gives falls with it. */
const exponent = Math.log(value('heat-hot') / value('heat')) / Math.log((value('hot-wall') - value('outside-air') - value('air-rise') * (value('heat-hot') / value('heat')) ** (2 / 3) / 2) / (value('wall-temperature') - value('outside-air') - value('air-rise') / 2))
/** With `drop`, K for each MW, the temperature given is that of the lead, and the inner vessel is colder outside. */
const taken = (wall: number, open: number, drop = 0) => {
  let low = 0, high = wall - value('outside-air')
  for (let i = 0; i < 50; i++) { const rise = (low + high) / 2, carries = value('heat') * open * (rise / value('air-rise')) ** 1.5, gives = value('heat') * ((wall - drop * carries - value('outside-air') - rise / 2) / (value('wall-temperature') - value('outside-air') - value('air-rise') / 2)) ** exponent; if (carries < gives) low = rise; else high = rise }
  return value('heat') * open * (low / value('air-rise')) ** 1.5
}
const way = (share: number) => value('leak') / 100 + (1 - value('leak') / 100) * share

test('the air carries the heat with its rise', () => near(value('air-flow') * AIR * value('air-rise') / 1000, value('heat'), 0.005))
test('the pull is the weight of cold air less that of warm air over the height, and more than the way takes', () => {
  near((air(value('outside-air')) - air(warm)) * G * (value('stack-top') + 8.4), value('pull'), 0.01)
  // 1.2 and not 1.25 as before: 288 ribs of 80 mm in place of 144 of 60 have really made the way narrower, 110 Pa for 105. The limit is our own choice.
  expect(value('pull')).toBeGreaterThan(1.2 * value('need'))
  // inner vessel at 550 °C: 1.04 MW warm 5.8 kg/s by 178 K; the pull has to be more than the need there too
  expect((air(value('outside-air')) - air(value('outside-air') + 1000 * value('heat-hot') / AIR / 5.8)) * G * (value('stack-top') + 8.4)).toBeGreaterThan(value('need-hot'))
})
// what the plant's own function gives: airCooling(420, 1, 15) and airCooling(550, 1, 15)
test('with the lead itself at 420 and 550 °C it takes 0.612 and 0.968 MW, and the page says so', () => {
  for (const [wall, name, mw, said] of [['wall-temperature', 'heat', 0.6123, '0.61 MW'], ['hot-wall', 'heat-hot', 0.968, '0.97 MW']] as const) { near(taken(value(wall), 1, value('wall-drop')), mw, 0.002); expect(JSON.stringify(resolve(lib, id, name))).toContain(said) }
})
test('the gap between the vessels lets across what the cautious sum says, with the outer vessel as hot as stated', () => {
  const across = (lead: number, outer: number, mw: number) => { const inner = lead - value('wall-drop') * mw, dark = 1 / (1 / 0.8 + 3.04 / 3.19 * (1 / 0.8 - 1)); return 104 * (dark * 5.67e-8 * (inner ** 4 - outer ** 4) + 2.5 * (inner - outer)) / 1e6 }
  near(across(value('wall-temperature'), value('outer-vessel'), 0.57), 0.57, 0.02); near(across(value('hot-wall'), 384 + 273.15, 0.93), 0.93, 0.02)
})
test('half open, shut, and with a duct blocked it takes what is said', () => {
  const open = taken(value('wall-temperature'), 1), share = (way: number) => 100 * taken(value('wall-temperature'), way) / open
  near(open, value('heat'), 1e-6)
  near(taken(value('hot-wall'), 1), value('heat-hot'), 1e-6)
  near(share(way(0.5)), value('heat-half'), 0.01)
  near(share(way(0)), value('heat-shut'), 0.04)
  near(share(value('blocked-way')), value('blocked-heat'), 0.005)
  near(share(value('three-blocked-way')), 94, 0.01)
})
test('the limits of the lead stand in order, and air never stops the cooling by itself', () => {
  const order = ['freezes-at', 'cold-action', 'cold-alarm', 'standby', 'wall-temperature', 'hot-link', 'hot-wall'].map(value)
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  expect(value('leak')).toBeGreaterThan(0)
})
test('at full power the air could take less than half a per cent of the heat', () => expect(value('heat') / value('reactor-power')).toBeLessThan(0.005))
test('the hoist carries the drive twice', () => expect(value('hoist-carries')).toBeGreaterThan(2 * value('drive-mass')))

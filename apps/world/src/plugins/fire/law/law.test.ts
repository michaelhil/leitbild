// The sums that were done on paper before the code, as assertions: each case of the table the first study's scenes are placed by.
import { describe, expect, test } from 'bun:test'
import { freeKW, isOver, LAW, lit, burn, type Stage } from './burning.ts'
import { curveOf, FIRE_CLASSES, FIRE_CLASS_IDS, middleOf, SPREAD, thingOf, type Thing } from './classes.ts'
import { HYDRANT_AFTER_S, litFire, second, withTank, type Fire, type FireEvent } from './fire.ts'

/** l/s of one hose, and the litres of one engine's tank and of a hydrant in a minute: the numbers the sums were done with. */
const HOSE = 230 / 60, TANK = 3_000, HYDRANT = 1_200
const MINUTE = 60

/** Water at a fire: from `onS`, so many hoses on tanks of so many litres; a hydrant at the place; a tanker that comes later; the second the water is taken away. */
interface Attack { readonly onS: number; readonly hoses: number; readonly tankL: number; readonly hydrantLPerMin?: number; readonly tanker?: { readonly atS: number; readonly litres: number }; readonly stopS?: number }
interface Ending { readonly end: Stage; readonly overS?: number; readonly heldS?: number; readonly waterL: number; readonly peakKW: number; readonly burnt: number; readonly happened: ReadonlyArray<readonly [FireEvent, number]> }

/** A thing from the moment it is lit until it is over, a second at a time, for twelve hours at most. */
const run = (thing: Thing, attack?: Attack, landingShare: number = LAW.landingShare): Ending => {
  let fire: Fire = litFire(), waterL = 0, peakKW = 0, heldS: number | undefined
  const happened: Array<readonly [FireEvent, number]> = []
  for (let s = 1; s <= 12 * 3_600; s++) {
    const from = s - 1
    if (attack !== undefined && from === attack.onS) fire = withTank(fire, attack.tankL)
    if (attack?.tanker !== undefined && from === attack.tanker.atS) fire = withTank(fire, attack.tanker.litres)
    const on = attack !== undefined && from >= attack.onS && (attack.stopS === undefined || from < attack.stopS)
    const out = second(thing, fire, s, { wantedLPerS: on ? attack.hoses * HOSE : 0, hydrantLPerS: (attack?.hydrantLPerMin ?? 0) / 60 }, landingShare)
    fire = out.fire; waterL += out.usedL; peakKW = Math.max(peakKW, fire.burning.nowKW)
    for (const event of out.happened) { happened.push([event, s]); if (event === 'held') heldS ??= s }
    if (isOver(fire.burning.stage)) return { end: fire.burning.stage, overS: s, ...(heldS === undefined ? {} : { heldS }), waterL, peakKW, burnt: fire.burning.burntMJ / thing.energyMJ, happened }
  }
  return { end: fire.burning.stage, ...(heldS === undefined ? {} : { heldS }), waterL, peakKW, burnt: fire.burning.burntMJ / thing.energyMJ, happened }
}
const minutes = (s: number | undefined): number => (s ?? Number.NaN) / MINUTE
const words = (ending: Ending): FireEvent[] => ending.happened.map(([event]) => event)

describe('a thing nobody fights', () => {
  test('grows to its peak and burns out, each class in its own time', () => {
    const table = { bin: [0.3, 26.1], car: [5, 47.7], room: [4, 119.6], house: [40, 144.2] } as const
    for (const kind of FIRE_CLASS_IDS) {
      const ending = run(middleOf(kind)), [peakMW, overMin] = table[kind]
      expect(ending.end).toBe('burnt out')
      expect(ending.peakKW / 1_000).toBeCloseTo(peakMW, 1)
      expect(minutes(ending.overS)).toBeCloseTo(overMin, 1)
      expect(ending.waterL).toBe(0)
      expect(words(ending)).toEqual(['burnt out'])
    }
  })

  test('a car is at 1 MW after four and a half minutes, a room after two', () => {
    const reaches = (thing: Thing, kW: number): number => { let state = lit(), s = 0; while (state.nowKW < kW) { state = burn(thing, state, { wantedLPerS: 0, givenLPerS: 0 }).state; s++ } return s / MINUTE }
    expect(reaches(middleOf('car'), 1_000)).toBeCloseTo(4.5, 1)
    expect(reaches(middleOf('room'), 1_000)).toBeCloseTo(2.2, 1)
    expect(reaches(middleOf('house'), 1_000)).toBeCloseTo(2.2, 1)
  })

  test('its heat release follows the energy burnt: a house is its first room until that room has burnt', () => {
    const house = middleOf('house'), { first } = FIRE_CLASSES.house
    expect(freeKW(house, first.holdMJ)).toBe(first.peakKW)
    expect(freeKW(house, first.holdMJ + 1)).toBeGreaterThan(first.peakKW)
    expect(freeKW(house, house.energyMJ * 0.5)).toBe(house.peakKW)
    expect(freeKW(house, house.energyMJ * 0.9)).toBeCloseTo(house.peakKW / 2, 6)
    expect(freeKW(house, house.energyMJ)).toBe(0)
  })
})

describe('the sums of the study, with the numbers of the middle of each class', () => {
  test('a car with one hose at minute 12 is out', () => {
    const ending = run(middleOf('car'), { onS: 12 * MINUTE, hoses: 1, tankL: TANK })
    expect(ending.end).toBe('out')
    expect(minutes(ending.heldS)).toBeCloseTo(15.3, 1)
    expect(minutes(ending.overS)).toBeCloseTo(25.3, 1)
    expect(Math.round(ending.waterL)).toBe(1_360)
    expect(ending.burnt).toBeCloseTo(0.34, 2)
    expect(words(ending)).toEqual(['water on', 'held', 'out'])
  })

  test('a room with one hose at minute 9 is out', () => {
    const ending = run(middleOf('room'), { onS: 9 * MINUTE, hoses: 1, tankL: TANK })
    expect(ending.end).toBe('out')
    expect(minutes(ending.overS)).toBeCloseTo(20.9, 1)
    expect(Math.round(ending.waterL)).toBe(1_216)
    expect(ending.burnt).toBeCloseTo(0.12, 2)
  })

  test('a house that is still one room is put out by one engine', () => {
    for (const minute of [8, 12]) {
      const ending = run(middleOf('house'), { onS: minute * MINUTE, hoses: 2, tankL: TANK })
      expect(ending.end).toBe('out')
      expect(ending.burnt).toBeLessThan(0.02)
    }
  })

  test('a house with one engine at minute 16 is lost', () => {
    const ending = run(middleOf('house'), { onS: 16 * MINUTE, hoses: 2, tankL: TANK })
    expect(ending.end).toBe('burnt out')
    expect(ending.burnt).toBeGreaterThan(0.99)
    expect(Math.round(ending.waterL)).toBe(TANK)
    expect(words(ending)).toEqual(['water on', 'tank empty', 'burnt out'])
    expect(minutes(ending.happened[1]![1])).toBeCloseTo(22.5, 1)
  })

  test('a tanker of 10,000 l with one engine does not save it', () => {
    const ending = run(middleOf('house'), { onS: 16 * MINUTE, hoses: 2, tankL: TANK, tanker: { atS: 24 * MINUTE, litres: 10_000 } })
    expect(ending.end).toBe('burnt out')
    expect(Math.round(ending.waterL)).toBe(TANK + 10_000)
  })

  test('two engines on a hydrant at minute 16 put it out', () => {
    const ending = run(middleOf('house'), { onS: 16 * MINUTE, hoses: 4, tankL: 2 * TANK, hydrantLPerMin: HYDRANT })
    expect(ending.end).toBe('out')
    expect(minutes(ending.heldS)).toBeCloseTo(20.2, 1)
    expect(minutes(ending.overS)).toBeCloseTo(32.8, 1)
    expect(ending.burnt).toBeCloseTo(0.041, 3)
    expect(words(ending)).toEqual(['water on', 'held', 'out'])
  })

  test('every minute later burns more of the house', () => {
    const burnt = [16, 20, 26].map(minute => run(middleOf('house'), { onS: minute * MINUTE, hoses: 4, tankL: 2 * TANK, hydrantLPerMin: HYDRANT }).burnt)
    expect(burnt.map(share => Math.round(share * 100))).toEqual([4, 13, 25])
  })
})

/** From less water to more: nobody, one hose, an engine, an engine with a tanker after eight minutes, an engine on a hydrant, two engines on a hydrant. */
const ladder = (onS: number): ReadonlyArray<Attack | undefined> => [
  undefined,
  { onS, hoses: 1, tankL: TANK },
  { onS, hoses: 2, tankL: TANK },
  { onS, hoses: 2, tankL: TANK, tanker: { atS: onS + 8 * MINUTE, litres: 10_000 } },
  { onS, hoses: 2, tankL: TANK, hydrantLPerMin: HYDRANT },
  { onS, hoses: 4, tankL: 2 * TANK, hydrantLPerMin: HYDRANT },
]
/** How bad an ending is: the share that burnt, and all of it when the thing was not put out. Every run of the grid comes to an end. */
const lost = (ending: Ending): number => {
  if (ending.overS === undefined) throw new Error(`a fire still ${ending.end} after twelve hours`)
  return ending.end === 'out' ? ending.burnt : 1
}

describe('more water never ends worse', () => {
  const shares = [0.5, 1, 2]
  const grid = shares.map(share => FIRE_CLASS_IDS.map(kind => [4, 8, 12, 16, 20, 26].map(minute => ladder(minute * MINUTE).map(attack => lost(run(middleOf(kind), attack, LAW.landingShare * share))))))

  test('over every class, six moments of the first water and the ladder from nobody to two engines on a hydrant', () => {
    for (const rung of grid[1]!.flat()) for (let k = 1; k < rung.length; k++) expect(rung[k]!).toBeLessThanOrEqual(rung[k - 1]!)
  })

  test('half and double the landing share keep the order', () => {
    for (const share of [0, 2]) for (const rung of grid[share]!.flat()) for (let k = 1; k < rung.length; k++) expect(rung[k]!).toBeLessThanOrEqual(rung[k - 1]!)
  })

  test('and more of the water landing never ends worse either', () => {
    const [half, whole, double] = grid.map(all => all.flat(2)) as [number[], number[], number[]]
    whole.forEach((ending, k) => { expect(ending).toBeLessThanOrEqual(half[k]!); expect(double[k]!).toBeLessThanOrEqual(ending) })
  })

  test('an outcome near a limit does flip: a house at minute 12 with one hose is saved at the share and lost at half of it', () => {
    const attack = { onS: 12 * MINUTE, hoses: 1, tankL: TANK }
    expect(run(middleOf('house'), attack).end).toBe('out')
    expect(run(middleOf('house'), attack, LAW.landingShare / 2).end).toBe('burnt out')
  })
})

describe('the limits', () => {
  test('water below the critical rate holds nothing: one hose on a fully burning house changes nothing', () => {
    const house = middleOf('house')
    let fought = withTank(litFire(), 1_000_000), free = litFire()
    for (let s = 1; s <= 40 * MINUTE; s++) {
      fought = second(house, fought, s, { wantedLPerS: s > 30 * MINUTE ? HOSE : 0, hydrantLPerS: 0 }).fire
      free = second(house, free, s, { wantedLPerS: 0, hydrantLPerS: 0 }).fire
    }
    // 40 MW burn on 667 m²: one hose lands 0.0006 l/(m² s) there, under the critical 0.0015.
    expect(fought.burning.nowKW).toBe(house.peakKW)
    expect(fought.burning).toEqual({ ...free.burning, waterS: 10 * MINUTE })
    expect(fought.burning.stage).toBe('growing')
    expect(fought.water.tankL).toBeCloseTo(1_000_000 - 10 * MINUTE * HOSE, 6)
  })

  test('water that stops during damping down: the thing flares and burns again', () => {
    const room = middleOf('room'), stopS = 13 * MINUTE
    const ending = run(room, { onS: 9 * MINUTE, hoses: 1, tankL: TANK, stopS })
    expect(words(ending)).toEqual(['water on', 'held', 'flared', 'burnt out'])
    expect(ending.happened[2]![1]).toBe(stopS + 1)
    expect(ending.end).toBe('burnt out')
    // It comes back as fast as the surface dries, not at once.
    let fire = litFire()
    fire = withTank(fire, TANK)
    const kW: number[] = []
    for (let s = 1; s <= stopS + LAW.dryS; s++) {
      fire = second(room, fire, s, { wantedLPerS: s > 9 * MINUTE && s <= stopS ? HOSE : 0, hydrantLPerS: 0 }).fire
      kW.push(fire.burning.nowKW)
    }
    expect(fire.burning.stage).toBe('flared')
    expect(kW[stopS - 1]).toBe(0)
    expect(kW[stopS + 30]!).toBeGreaterThan(0)
    expect(kW[stopS + 30]!).toBeLessThan(kW.at(-1)! / 5)
  })

  test('water that comes back holds it again', () => {
    const room = middleOf('room')
    let fire = withTank(litFire(), 2 * TANK)
    const happened: FireEvent[] = []
    for (let s = 1; s <= 60 * MINUTE && !isOver(fire.burning.stage); s++) {
      const on = s > 9 * MINUTE && !(s > 13 * MINUTE && s <= 16 * MINUTE)
      const out = second(room, fire, s, { wantedLPerS: on ? HOSE : 0, hydrantLPerS: 0 })
      fire = out.fire; happened.push(...out.happened)
    }
    expect(happened).toEqual(['water on', 'held', 'flared', 'water on', 'held', 'out'])
  })

  test('a hydrant feeds from three minutes after the first water, and never fills the tanks above what they hold', () => {
    const house = middleOf('house'), onS = 16 * MINUTE
    let fire = litFire()
    const tank: number[] = []
    for (let s = 1; s <= 30 * MINUTE; s++) {
      if (s - 1 === onS) fire = withTank(fire, TANK)
      fire = second(house, fire, s, { wantedLPerS: s > onS ? 2 * HOSE : 0, hydrantLPerS: HYDRANT / 60 }).fire
      tank.push(fire.water.tankL)
    }
    const first = fire.water.firstOnS!
    expect(first).toBe(onS + 1)
    // Until the line is laid the tank only falls.
    expect(tank[first + HYDRANT_AFTER_S - 2]!).toBeCloseTo(TANK - HYDRANT_AFTER_S * 2 * HOSE, 6)
    expect(tank[first + HYDRANT_AFTER_S + 60]!).toBeGreaterThan(tank[first + HYDRANT_AFTER_S - 2]!)
    expect(Math.max(...tank)).toBeLessThanOrEqual(TANK)
    expect(tank.at(-1)!).toBeCloseTo(TANK - 2 * HOSE, 6)
  })

  test('a hydrant that gives less than the nozzles take leaves them short once the tank is empty', () => {
    const house = middleOf('house'), weak = 120
    const ending = run(house, { onS: 26 * MINUTE, hoses: 4, tankL: 2 * TANK, hydrantLPerMin: weak })
    expect(words(ending).slice(0, 2)).toEqual(['water on', 'tank empty'])
    // From then on the nozzles get what the hydrant gives.
    let fire = withTank(litFire(), 2 * TANK), usedL = 0
    for (let s = 1; s <= 40 * MINUTE; s++) { const out = second(house, fire, s, { wantedLPerS: s > 26 * MINUTE ? 4 * HOSE : 0, hydrantLPerS: weak / 60 }); fire = out.fire; usedL = out.usedL }
    expect(usedL).toBeCloseTo(weak / 60, 6)
    expect(fire.water.short).toBe(true)
  })

  test('a thing that is over stays as it is and takes no water', () => {
    const car = middleOf('car'), ending = run(car)
    let fire: Fire = withTank({ ...litFire(), burning: { ...lit(), stage: 'burnt out', burntMJ: car.energyMJ } }, TANK)
    const out = second(car, fire, (ending.overS ?? 0) + 1, { wantedLPerS: HOSE, hydrantLPerS: 0 })
    expect(out).toEqual({ fire, usedL: 0, happened: [] })
  })
})

describe('the draw of a thing', () => {
  test('the same seed and name give the same thing, every time and whatever else burns', () => {
    const one = curveOf('house', 'scene-a', 'fire:call-1')
    curveOf('car', 'scene-a', 'fire:call-2'); curveOf('house', 'scene-a', 'fire:call-3')
    expect(curveOf('house', 'scene-a', 'fire:call-1')).toEqual(one)
    expect(curveOf('house', 'scene-a', 'fire:call-2')).not.toEqual(one)
    expect(curveOf('house', 'scene-b', 'fire:call-1')).not.toEqual(one)
  })

  test('each number lies within the spread about its class\'s, and the three are drawn apart', () => {
    for (const kind of FIRE_CLASS_IDS) for (let n = 0; n < 200; n++) {
      const of = FIRE_CLASSES[kind], curve = curveOf(kind, 'a seed', `fire:${n}`)
      const shares = [curve.growth / of.growth, curve.peakKW / of.peakKW, curve.energyMJ / of.energyMJ]
      for (const share of shares) { expect(share).toBeGreaterThanOrEqual(1 - SPREAD); expect(share).toBeLessThan(1 + SPREAD) }
      expect(new Set(shares).size).toBe(3)
    }
  })

  test('every thing a class can draw is one the law can burn', () => {
    for (const kind of FIRE_CLASS_IDS) for (let n = 0; n < 8; n++) expect(run(thingOf(kind, curveOf(kind, 'a seed', `fire:${n}`))).end).toBe('burnt out')
  })

  test('the draws fill their range', () => {
    const shares = Array.from({ length: 400 }, (_, n) => curveOf('room', 'a seed', `fire:${n}`).peakKW / FIRE_CLASSES.room.peakKW)
    expect(Math.min(...shares)).toBeLessThan(1 - SPREAD * 0.9)
    expect(Math.max(...shares)).toBeGreaterThan(1 + SPREAD * 0.9)
    expect(shares.reduce((sum, share) => sum + share, 0) / shares.length).toBeCloseTo(1, 1)
  })

  test('a number that is given is taken as it is, and the others are drawn as before', () => {
    const drawn = curveOf('car', 'a seed', 'fire:1'), given = curveOf('car', 'a seed', 'fire:1', { peakKW: 4_200 })
    expect(given).toEqual({ ...drawn, peakKW: 4_200 })
  })

  test('a curve no thing of the class can have is refused in words', () => {
    expect(() => thingOf('house', { growth: 0.047, peakKW: 3_000, energyMJ: 125_000 })).toThrow('a house burns hotter than its first room: peakKW must be above 4000')
    expect(() => thingOf('house', { growth: 0.047, peakKW: 40_000, energyMJ: 2_000 })).toThrow('energyMJ must be above 2400')
    expect(() => thingOf('car', { growth: 0, peakKW: 5_000, energyMJ: 6_000 })).toThrow('growth must be a number above 0')
    expect(thingOf('car', curveOf('car', 'a seed', 'fire:1')).kWPerM2).toBe(FIRE_CLASSES.car.kWPerM2)
  })
})

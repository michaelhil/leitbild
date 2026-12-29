import { expect, test } from 'bun:test'
import { eight, leadHeatCapacity, leadHeatKw, type FromLead } from '../src/engines/lead-plant/laws/sim/physics/contract.ts'
import { startingOrders } from '../src/engines/lead-plant/laws/sim/physics/plant.ts'
import { guessCycle, headerH, headerOf, stepCycle, topSteamFlow, type Cycle } from '../src/engines/lead-plant/laws/sim/physics/steam-cycle.ts'
import { coldestTubeC, frozenLossPa, wayShut, finish, fullLeadKgPerS, generatorKj, guessGenerator, isDry, prepare, steamC, type Generator } from '../src/engines/lead-plant/laws/sim/physics/steam-generator.ts'
import {
  boilingAt, boilingCByFormula, boilingMpa, boilingMpaByFormula, denseByDensity, denseByFormula, steamByFormula, waterAt, waterByFormula, waterOfTemperature,
} from '../src/engines/lead-plant/laws/sim/physics/steam-properties.ts'
import { readSteam, startSteam, steamSchema, stepSteam, type SteamState } from '../src/engines/lead-plant/laws/sim/physics/steam.ts'

// The steam side alone, against the numbers of the notes pages "Steam generators" and "Top heater". The lead side is
// a stand-in that exists only here: a core whose power is given, a hot and a cold pool, and pumps that run down.

const between = (value: number, middle: number, off: number): void => { expect(value).toBeGreaterThanOrEqual(middle - off); expect(value).toBeLessThanOrEqual(middle + off) }

// ---- Water and steam

test('the steam formulas give the check values printed with them', () => {
  // IAPWS R7-97(2012), tables 5, 15, 33, 35 and 36.
  const cold = waterByFormula(3, 26.85), warm = waterByFormula(3, 226.85), steam = steamByFormula(30, 426.85), thin = steamByFormula(0.0035, 26.85), dense = denseByDensity(500, 376.85), light = denseByDensity(200, 376.85)
  for (const [is, printed] of [
    [cold.v, 0.100215168e-2], [cold.h, 0.115331273e3], [cold.s, 0.392294792], [warm.v, 0.120241800e-2], [warm.h, 0.975542239e3], [warm.s, 0.258041912e1],
    [steam.v, 0.542946619e-2], [steam.h, 0.263149474e4], [steam.s, 0.517540298e1], [thin.v, 0.394913866e2], [thin.h, 0.254991145e4],
    [dense.mpa, 0.255837018e2], [dense.h, 0.186343019e4], [light.mpa, 0.222930643e2], [light.h, 0.237512401e4],
    [boilingMpaByFormula(326.85), 0.123443146e2], [boilingCByFormula(10) + 273.15, 0.584149488e3],
  ] as const) expect(Math.abs(is / printed - 1)).toBeLessThan(1e-8)
})

test('the steam table is within 0.15 K and 0.3 % of volume of the formulas, from 0.03 to 200 bar and to 600 °C', () => {
  let kelvin = 0, volume = 0
  const compare = (mpa: number, exact: { readonly t: number; readonly h: number; readonly v: number }): void => {
    const read = waterAt(mpa, exact.h)
    kelvin = Math.max(kelvin, Math.abs(read.t - exact.t)); volume = Math.max(volume, Math.abs(read.v / exact.v - 1))
  }
  for (let mpa = 0.003; mpa <= 20; mpa *= 1.037) {
    const boils = boilingCByFormula(mpa), border = mpa > 16.53 ? 572.54459862746 + Math.sqrt((mpa - 13.918839778870) / 1.0192970039326e-3) - 273.15 : 0
    for (let t = 1; t < boils - 0.01; t += 4.3) compare(mpa, t > 350 ? denseByFormula(mpa, t, 1 / boilingAt(mpa).waterV) : waterByFormula(mpa, t))
    for (let t = boils + 0.01; t <= 600; t += 5.9) compare(mpa, t < border ? denseByFormula(mpa, t, 1 / boilingAt(mpa).steamV) : steamByFormula(mpa, t))
  }
  expect(kelvin).toBeLessThan(0.15)
  expect(volume).toBeLessThan(0.003)
})

// ---- One steam generator, its pressure held

const fullLead = fullLeadKgPerS, fullFeed = 77.5 / 8
interface Held { readonly unit: Generator; readonly fromLeadMw: number; readonly leadOutC: number; readonly steamKgPerS: number; /** Most that steam was hotter than the lead at its end, K. */ readonly overLeadK: number }
const generatorRun = (from: Generator, seconds: number, lead: number, leadC: number, feed: (t: number) => number, feedC: number, watch: (t: number, now: Held) => void = () => {}): Held => {
  let unit = from, now: Held | undefined, overLeadK = -Infinity
  const feedH = waterOfTemperature(18, feedC).h
  for (let k = 0; k < Math.round(seconds * 10); k++) {
    const before = generatorKj(unit), kgPerS = feed(k / 10)
    const prepared = prepare(unit, { leadKgPerS: lead, leadC, covered: 1, feedKgPerS: kgPerS, feedH, headerH: 3_378, seconds: 0.1 })
    const leaves = prepared.kgPerS - (16.75 - unit.mpa) * prepared.perMpa, done = finish(prepared, 16.75, leaves)
    unit = done.unit
    overLeadK = Math.max(overLeadK, steamC(unit) - unit.lead.at(-1)!)
    now = { unit, fromLeadMw: prepared.leadKw.reduce((sum, kw) => sum + kw, 0) / 1_000, leadOutC: prepared.leavingC, steamKgPerS: leaves, overLeadK }
    // In no step does heat go astray.
    const balance = leadHeatKw(lead, leadC) + kgPerS * feedH - leadHeatKw(lead, prepared.leavingC) - done.steamKw - (generatorKj(unit) - before) / 0.1
    expect(Math.abs(balance)).toBeLessThan(5)
    watch(k / 10 + 0.1, now)
  }
  return now!
}

test('a steam generator gives its rated heat, and at half load steam as hot as the lead', () => {
  const full = generatorRun(guessGenerator(), 150, fullLead, 550, () => fullFeed, 340)
  between(full.fromLeadMw, 17.43, 0.174); between(full.leadOutC, 420, 2); between(steamC(full.unit), 531, 5)
  const half = generatorRun(guessGenerator(), 150, fullLead / 2, 550, () => fullFeed / 2, 340)
  between(half.fromLeadMw, 8.95, 0.134); between(half.unit.lead.at(-1)! - steamC(half.unit), 0, 6)
  // In no step is steam hotter than the lead at its end.
  expect(Math.max(full.overLeadK, half.overLeadK)).toBeLessThan(0.001)
})

test('with cold feedwater at half load lead freezes on the tubes while the lead leaving looks safe', () => {
  const { unit, leadOutC, overLeadK } = generatorRun(guessGenerator(), 200, fullLead / 2, 550, () => fullFeed / 2, 170)
  between(leadOutC, 357, 5); between(coldestTubeC(unit, fullLead / 2, fullFeed / 2, 170), 280, 15); expect(overLeadK).toBeLessThan(0.001)
})

test('lead freezes on cold tubes until the layer holds the cold back, and warm feedwater melts all of it again', () => {
  const warm = generatorRun(guessGenerator(), 150, fullLead / 2, 550, () => fullFeed / 2, 340)
  expect(wayShut(warm.unit)).toBe(0)
  let beganS = 0
  const cold = generatorRun(warm.unit, 400, fullLead / 2, 550, () => fullFeed / 2, 170, (t, { unit }) => { if (beganS === 0 && wayShut(unit) > 0) beganS = t })
  expect(beganS).toBeGreaterThan(0); expect(beganS).toBeLessThan(60)
  // Settled: what the lead gives the face of the layer goes through the layer and half the tube wall. Worked out here on its own, for the second tubes; round the first all the lead is solid.
  expect(cold.unit.frozenKg[0]!).toBeCloseTo(148, 0)
  const cellKg = 7_400 * 0.03, reach2 = 0.008 ** 2 + 7_400 / 10_550 / (Math.PI * 80 * 23.6), radius = Math.sqrt(0.008 ** 2 + cold.unit.frozenKg[1]! / cellKg * (reach2 - 0.008 ** 2))
  const film = 4_420 + 5_140 * (0.5 / (1 - wayShut(cold.unit))) ** 0.67, given = (cold.unit.lead[1]! - 327.45) / (1 / film * 0.008 / radius + 7e-5)
  const passed = (327.45 - cold.unit.metal[1]!) / (0.008 * Math.log(radius / 0.008) / 31 + 11.5e-5 / 2)
  between(passed / given, 1, 0.1)
  // The outermost turn is narrowed, and lead still finds its way round the tubes where the water enters.
  expect(wayShut(cold.unit)).toBeGreaterThan(0.3); expect(wayShut(cold.unit)).toBeLessThan(0.9)
  const again = generatorRun(cold.unit, 120, fullLead / 2, 550, () => fullFeed / 2, 340)
  expect(again.unit.frozenKg.every(kg => kg === 0)).toBe(true)
})

test('a steam generator frozen shut turns to solid lead from the feedwater end, and hot lead opens it again', () => {
  // A trickle of lead, and feedwater that nobody cut; `generatorRun` holds the heat account in every step.
  const shut = generatorRun(guessGenerator(), 400, 1, 430, () => fullFeed / 10, 170)
  expect(wayShut(shut.unit)).toBeGreaterThan(0.99); expect(shut.unit.lead[0]!).toBeLessThan(327); expect(frozenLossPa(shut.unit)).toBeGreaterThan(1e5)
  const open = generatorRun(shut.unit, 400, fullLead / 5, 480, () => 0, 340)
  expect(wayShut(open.unit)).toBe(0); expect(open.unit.lead[0]!).toBeGreaterThan(450)
})

test('without feedwater a steam generator boils dry in seconds and stays unharmed', () => {
  const full = generatorRun(guessGenerator(), 150, fullLead, 550, () => fullFeed, 340)
  let halfAt = 0, dryAt = 0, apartAt15 = 99
  const { overLeadK } = generatorRun(full.unit, 20, fullLead, 550, t => fullFeed * Math.max(0, 1 - t / 2), 340, (t, now) => {
    if (halfAt === 0 && now.fromLeadMw < full.fromLeadMw / 2) halfAt = t
    if (dryAt === 0 && isDry(now.unit)) dryAt = t
    // Where the tubes end. The place behind it also holds 4 kg of steam in the collectors, 12 kJ/K; standing still it gets 0.34 kW/K, so it follows in half a minute.
    if (Math.abs(t - 15) < 0.01) apartAt15 = now.unit.lead.at(-1)! - waterAt(now.unit.mpa, now.unit.water.at(-2)!).t
  })
  between(halfAt, 5, 2); between(dryAt, 13, 5); expect(apartAt15).toBeLessThan(3); expect(overLeadK).toBeLessThan(0.001)
})

test('a trickle of feedwater makes a steady trickle of steam', () => {
  for (const share of [0.02, 0.05, 0.15]) {
    const flows: number[] = []
    // Looked at after 200 seconds and no longer 180: the 4 kg of steam behind the tubes follow the lead half a minute later.
    const { unit } = generatorRun(guessGenerator(), 220, 185, 480, () => fullFeed * share, 340, (t, now) => { if (t > 200) flows.push(now.steamKgPerS / fullFeed) })
    expect(Math.max(...flows) - Math.min(...flows)).toBeLessThan(0.001)
    between(flows.at(-1)!, share, 0.001)
    // The lead came 70 K colder than it was, and steam and tubes followed it seconds later. At rest no steam is hotter than its lead.
    expect(steamC(unit) - unit.lead.at(-1)!).toBeLessThan(0.001)
  }
})

// ---- The circuit alone, its steam given

const circuit = (seconds: number, topKgPerS: (cycle: Cycle) => number, headerMpa: number): Cycle => {
  let cycle = guessCycle(3_378)
  for (let k = 0; k < seconds * 10; k++) {
    cycle = stepCycle({ ...cycle, header: headerOf(headerMpa, 3_378) }, {
      steamKgPerS: 77.5, steamKw: 77.5 * 3_378, turbineKgPerS: 63.5, bypassKgPerS: 0, topKgPerS: topKgPerS(cycle), feedKgPerS: 77.5, feedMpa: 18.2, feedPumpMpa: 19, condensateMostKgPerS: 90, seaKgPerS: 3_000, makeUpKgPerS: 0, drainKgPerS: 0, seconds: 0.1,
    }).cycle
  }
  return cycle
}

test('with the header at 150 bar and its valve wide open, the top heater falls 3 K short', () => {
  const v = waterAt(15, 3_378).v
  between(circuit(600, cycle => topSteamFlow(1, 15, v, boilingMpa(cycle.topShellC)), 15).topCells.at(-1)!, 337, 2)
})

test('without its steam, and the turbine taking no more than before, the feedwater comes as the bleeds leave it', () => {
  // By hand: at 75 bar steam condenses at 290.5 °C, and the water leaves 2.5 K below: 288. Without the top heater's drain the last heater must
  // take all its heat, 77.5 x 273 kJ/kg, from its bleed: 11.2 kg/s at 1,890 kJ/kg, 2.7 more than at full load. That is 6 % of the 45 kg/s
  // that flow on, so the pressure there falls by 6 % to 70.7 bar, and the boiling point by 4 K.
  between(circuit(900, () => 0, 16.5).pipe.at(-1)!, 284, 3)
})

// ---- The whole steam side

interface Stand { readonly power?: (t: number, stand: Running) => number; readonly leadShare?: (t: number, stand: Running) => number }
interface Running {
  t: number; steam: SteamState; hotC: number; coldC: number; coreC: number; pumps: number[]; trippedAt: number | undefined
  readonly orders: Record<string, number | boolean>
  readonly step: (dt?: number) => void; readonly run: (seconds: number, watch?: () => void) => void; readonly read: (path: string) => number
  /** Worst miss of the heat account, kW; least and most header pressure, bar; the coldest lead that left a generator. */
  missKw: number; leastBar: number; mostBar: number; coldestC: number
}
/** A core of 50 t, a hot pool of 215 t and a cold pool of 940 t of lead; the vessel's air takes 650 kW. */
const stand = ({ power = () => 1, leadShare = () => 1 }: Stand = {}): Running => {
  let stored: number | undefined
  const me: Running = {
    t: 0, steam: startSteam(550), hotC: 550, coldC: 420, coreC: 550, pumps: new Array<number>(8).fill(1), trippedAt: undefined, orders: { ...startingOrders }, missKw: 0, leastBar: 999, mostBar: 0, coldestC: 999,
    read: path => Number(readSteam(me.steam, name => me.orders[name]!)[path]),
    run: (seconds, watch = () => {}) => { for (let k = 0; k < Math.round(seconds * 10); k++) { me.step(); watch() } },
    step: (dt = 0.1) => {
      me.t += dt
      if (me.orders['CORE.tripOrder'] === true && me.trippedAt === undefined) { me.trippedAt = me.t; me.orders['TG.tripOrder'] = true }
      const since = me.trippedAt === undefined ? undefined : me.t - me.trippedAt, decayKw = since === undefined ? 0 : 140e3 * 0.0622 * (Math.max(1, since) ** -0.2 - (since + 9e7) ** -0.2)
      const reactorKw = since === undefined ? 140e3 * power(me.t, me) : decayKw + 126e3 * Math.exp(-since / 0.8)
      me.pumps = me.pumps.map((speed, index) => {
        const wanted = me.orders[`LP${index + 1}.run`] !== true ? 0 : since === undefined ? leadShare(me.t, me) : 0.2
        return wanted < speed ? Math.max(wanted, speed - speed * speed / 3 * dt) : Math.min(wanted, speed + 0.1 * dt)
      })
      const stands = me.pumps.map((speed, index) => me.orders[`LP${index + 1}.run`] !== true && speed < 0.35), some = stands.includes(true)
      const flows = me.pumps.map((speed, index) => fullLead * (stands[index]! ? -0.41 : some ? 1.03 * speed : speed)), core = flows.reduce((sum, flow) => sum + flow, 0)
      const given: FromLead = {
        through: eight(index => ({ kgPerS: flows[index]!, enteringC: flows[index]! >= 0 ? me.hotC : me.coldC, covered: 1 })), coreInletC: me.coldC, inletsShownC: [me.coldC, me.coldC], inletsOnHold: [false, false], coreOutletC: me.coreC, coldPoolC: me.coldC, shutDown: me.orders['CORE.tripOrder'] === true,
        meanLeadC: (215 * me.hotC + 940 * me.coldC + 60 * (me.hotC + me.coldC) / 2) / 1_215, reactorKw, decayKw, leadPumpKw: eight(index => 16.4 * me.pumps[index]! ** 3), heaterKw: [0, 0],
      }
      const { state, back, book } = stepSteam(me.steam, path => me.orders[path]!, given, dt)
      if (stored !== undefined) me.missKw = Math.max(me.missKw, Math.abs((book.storedKj - stored) / dt - book.inKw + book.outKw))
      stored = book.storedKj
      me.steam = state
      let toHotKw = core * leadHeatCapacity * (me.coreC - me.hotC), toColdKw = -650
      flows.forEach((flow, index) => { const kw = back.leavingKw[index]! - leadHeatKw(flow, flow >= 0 ? me.coldC : me.hotC); if (flow >= 0) toColdKw += kw; else toHotKw += kw })
      me.coreC += dt * (reactorKw + core * leadHeatCapacity * (me.coldC - me.coreC)) / (50e3 * leadHeatCapacity + 9e3)
      me.hotC += dt * toHotKw / (215e3 * leadHeatCapacity + 20e3); me.coldC += dt * toColdKw / (940e3 * leadHeatCapacity + 40e3)
      const bar = state.cycle.header.mpa * 10
      me.leastBar = Math.min(me.leastBar, bar); me.mostBar = Math.max(me.mostBar, bar)
      me.coldestC = Math.min(me.coldestC, ...state.units.map(unit => unit.shown.leavingC))
    },
  }
  return me
}
/** A stand-in for rods and lead pumps that follow the load. */
const following: Stand = { power: (_t, me) => Math.max(0.05, me.steam.feed.loadShare + (550 - me.coreC) * 0.01), leadShare: (_t, me) => Math.max(0.2, me.steam.feed.loadShare) }

test('full power stands still for ten minutes, with the heat balance of the plant', () => {
  const plant = stand()
  plant.run(600)
  between(plant.read('TG.electricPower'), 57.7, 0.577); between(plant.leastBar, 165, 0.2); between(plant.mostBar, 165, 0.2)
  between(plant.read('TOP.outletTemperature'), 340, 1); between(plant.read('TOP.steamFlow'), 13.8, 0.4); between(plant.read('TOP.shellPressure'), 15.4, 0.3)
  between(plant.read('FP.flow') * (waterOfTemperature(18.2, 340).h - waterOfTemperature(18.2, plant.read('HPH.outletTemperature')).h) / 1_000, 24.2, 0.484)
  between(plant.read('SG1.leadOutletTemperature'), 420, 3); between(plant.read('COND.pressure'), 4_500, 200); between(plant.read('GRID.netPower'), 55, 0.6); between(plant.read('DEA.level'), 60, 1)
  // At rest nothing is left over: the account closes to a watt.
  expect(plant.missKw).toBeLessThan(0.001)
})

test('the load goes from 100 to 70 % and back: the turbine valves hold the pressure, the feedwater the lead', () => {
  const plant = stand(following)
  plant.run(10)
  plant.orders['TG.loadDemand'] = 38.8 // MW at 70 % of full flow
  plant.run(900)
  between(plant.read('FP.flow') / 77.5, 0.7, 0.07); between(plant.coldC, 420, 5)
  plant.orders['TG.loadDemand'] = 57.8
  plant.run(1_200)
  between(plant.read('TG.electricPower'), 57.7, 0.577); between(plant.coldC, 420, 5)
  expect(plant.leastBar).toBeGreaterThan(160); expect(plant.mostBar).toBeLessThan(172); expect(plant.missKw).toBeLessThan(0.001)
})

test('after a trip the feedwater runs back in 5 s, and in the next hour the lead cools by 30 K', () => {
  const plant = stand()
  plant.run(5)
  plant.orders['CORE.tripOrder'] = true
  plant.run(5)
  expect(plant.read('FP.flow') / 77.5).toBeLessThan(0.08)
  plant.run(595)
  const mean = (): number => (plant.hotC * 215 + plant.coldC * 940) / 1_155, before = mean()
  plant.run(3_000)
  between((before - mean()) * 3_600 / 3_000, 30, 3)
  // The safety valves stay shut, no lead comes near its alarm, and the feedwater stays hot.
  expect(plant.mostBar).toBeLessThan(185); expect(plant.leastBar).toBeGreaterThan(160); expect(plant.coldestC).toBeGreaterThan(380)
  between(plant.read('FWH.temperature'), 340, 3); expect(plant.missKw).toBeLessThan(0.001)
})

test('a stopped lead pump: its generator loses its feedwater in seconds, and the others carry on', () => {
  const plant = stand()
  plant.run(5)
  plant.orders['LP1.run'] = false
  plant.run(12)
  expect(plant.read('SG1.feedFlow')).toBe(0)
  plant.run(120)
  between(plant.read('FP.flow') / 77.5, 0.85, 0.02); expect(plant.read('SG1.heat')).toBeLessThan(0.1)
  // Cold lead runs through it to the hot pool, and nothing chills it on the way.
  between(plant.read('SG1.leadOutletTemperature'), plant.coldC, 5)
  expect(plant.leastBar).toBeGreaterThan(160); expect(plant.mostBar).toBeLessThan(172)
})

test('the top heater loses its steam at full load: 39 s to feedwater colder than freezing lead, and no lead freezes', () => {
  const plant = stand()
  plant.run(5)
  plant.orders['TOP.steamLost'] = true
  let coldAt = 0, tube = 999
  plant.run(300, () => { if (coldAt === 0 && plant.read('FWH.temperature') < 327) coldAt = plant.t - 5; tube = Math.min(tube, plant.read('SG1.coldestTubeTemperature')) })
  between(coldAt, 39, 10); expect(tube).toBeGreaterThan(335)
})

test('at half load without the turbine the top heater holds the feedwater hot; without its steam lead freezes on the tubes', () => {
  const plant = stand(following)
  plant.orders['TG.loadDemand'] = 27 // MW at half of full flow
  plant.run(900)
  plant.orders['TG.tripOrder'] = true
  // Half the feedwater exactly, as the page has it: by itself the slow trim makes it a little less.
  plant.orders['FP.feedAutomatic'] = false; plant.orders['FP.feedDemand'] = 50
  let outlet = 999
  plant.run(900, () => { outlet = Math.min(outlet, plant.read('TOP.outletTemperature')) })
  expect(outlet).toBeGreaterThan(335); between(plant.read('TOP.steamFlow'), 18.6, 1)
  const from = plant.t
  plant.orders['TOP.steamLost'] = true
  let coldAt = 0, freezesAt = 0
  plant.run(240, () => {
    if (coldAt === 0 && plant.read('FWH.temperature') < 327) coldAt = plant.t - from
    if (freezesAt === 0 && plant.read('SG1.coldestTubeTemperature') < 327.45) freezesAt = plant.t - from
  })
  between(coldAt, 56, 15); between(freezesAt, 135, 45)
})

test('a turbine trip at full power opens the bypass at once, and the safety valves stay shut', () => {
  const plant = stand({ power: t => Math.max(0.55, 1 - Math.max(0, t - 5) / 60) })
  plant.run(5)
  plant.orders['TG.tripOrder'] = true
  plant.run(1)
  expect(plant.read('BYP.position')).toBeGreaterThan(50); expect(plant.read('GCB.closed')).toBe(0)
  plant.run(300)
  expect(plant.mostBar).toBeLessThan(185); between(plant.read('HDR.pressure'), 16.8, 0.1); between(plant.read('FP.flow') / 77.5, 0.55, 0.01)
})

test('one generator is isolated and brought back: feedwater first, steam after 15 s, then it empties into the relief tank; back again it fills with steam before it gets water', () => {
  const plant = stand()
  plant.run(5)
  plant.orders['SG3.isolate'] = true
  plant.run(3)
  expect(plant.read('SG3.feedFlow')).toBe(0); expect(plant.read('SG3.steamValvePosition')).toBe(100)
  plant.run(17)
  expect(plant.read('SG3.steamValvePosition')).toBe(0)
  plant.run(100)
  // What is left in it has the lead's temperature, and no more pressure than the lead around its tubes.
  between(plant.read('SG3.steamTemperature'), plant.hotC, 5); expect(plant.read('SG3.pressure')).toBeLessThan(0.45)
  plant.orders['SG3.isolate'] = false
  // From then until its water flows it says that it fills, and nothing else would.
  let silent = 0, both = 0
  const look = (): void => { if (plant.read('SG3.filling') === 0 && plant.read('SG3.feedFlow') === 0) silent++; if (plant.read('SG3.filling') === 1 && plant.read('SG3.feedFlow') > 0) both++ }
  plant.run(20, look)
  expect(plant.read('SG3.feedFlow')).toBe(0); expect(plant.read('SG3.pressure')).toBeGreaterThan(1); expect(plant.read('SG3.filling')).toBe(1); expect(plant.read('SG2.filling')).toBe(0)
  plant.run(280, look)
  expect(silent).toBeLessThanOrEqual(2); expect(both).toBe(0)
  expect(plant.read('SG3.feedFlow') / fullFeed).toBeGreaterThan(0.95)
  expect(plant.leastBar).toBeGreaterThan(160); expect(plant.mostBar).toBeLessThan(172); expect(plant.missKw).toBeLessThan(0.001)
})

test('without sea water the vacuum goes, the bypass shuts, and the safety valves carry the steam away', () => {
  const plant = stand()
  let lifted = false
  plant.run(200, () => {
    plant.steam = { ...plant.steam, electrical: { ...plant.steam.electrical, seaPumps: [0, 0] } }
    if (plant.read('COND.pressure') > 25_000) plant.orders['CORE.tripOrder'] = true
    lifted ||= plant.read('SG1.safetyValveOpen') === 1
  })
  expect(plant.trippedAt).toBeLessThan(90); expect(plant.read('BYP.position')).toBe(0); expect(lifted).toBe(true)
  expect(plant.mostBar).toBeGreaterThan(180); expect(plant.mostBar).toBeLessThan(190); expect(plant.missKw).toBeLessThan(0.001)
})

test('without the grid the buses are dead for 10 s, the batteries fall, and the diesels take over', () => {
  const plant = stand()
  plant.run(5)
  plant.orders['GRID.lost'] = true
  plant.orders['CORE.tripOrder'] = true
  plant.run(8)
  expect([plant.read('BUSA.energized'), plant.read('BUSB.energized'), plant.read('GCB.closed'), plant.read('FP.running'), plant.read('DGA.power')]).toEqual([0, 0, 0, 0, 0])
  expect(plant.read('BATA.charge')).toBeLessThan(100)
  plant.run(30)
  expect([plant.read('BUSA.energized'), plant.read('BUSB.energized'), plant.read('GRID.importPower')]).toEqual([1, 1, 0])
  expect(plant.read('DGA.power')).toBeGreaterThan(100); expect(plant.read('DGA.power')).toBeLessThan(1_500); expect(plant.read('FP.running')).toBe(2)
})

test('a diesel started by hand idles beside a live bus and stops by itself', () => {
  const plant = stand()
  plant.orders['DGA.start'] = true
  plant.run(0.1)
  plant.orders['DGA.start'] = false
  plant.run(15)
  expect([plant.read('DGA.speed'), plant.read('DGA.power'), plant.read('DGB.speed')]).toEqual([1_500, 0, 0])
  plant.run(600)
  expect(plant.read('DGA.speed')).toBe(0)
})

test('feedwater by hand is what is asked for, but never more than the lead can warm', () => {
  const plant = stand({ power: () => 0.5, leadShare: () => 0.6 })
  plant.orders['FP.feedAutomatic'] = false
  plant.orders['FP.feedDemand'] = 45
  plant.run(60)
  between(plant.read('FP.flow') / 77.5, 0.45, 0.005)
  plant.orders['FP.feedDemand'] = 100
  plant.run(60)
  between(plant.read('FP.flow') / 77.5, 0.6, 0.005)
})

test('too much feedwater by hand after a trip: each generator takes only what its slow lead can warm', () => {
  const plant = stand()
  plant.orders['FP.feedAutomatic'] = false
  plant.run(5)
  plant.orders['CORE.tripOrder'] = true
  plant.run(900)
  // Reckoned: a fifth of a unit's lead carries 27 kW for each K. Its feedwater, a share of a fifth of 9.7 kg/s that falls from all at 400 °C to nothing at 380 °C, takes 1,400 kJ/kg: 136 kW for each K above 380.
  const leavingC = (27 * plant.hotC + 136 * 380) / (27 + 136)
  for (const unit of plant.steam.units) { expect(Math.abs(unit.shown.leavingC - leavingC)).toBeLessThan(3); expect(unit.tooCold).toBe(false) }
  expect(plant.coldestC).toBeGreaterThan(375)
})

test('at 200 bar the safety valves bring the pressure back; a unit still above it ends the calculation in words', () => {
  const at = (bar: number, plant: Running): void => {
    const units = plant.steam.units.map(unit => ({ ...unit, generator: { ...unit.generator, mpa: bar / 10 } }))
    plant.steam = steamSchema.parse({ ...plant.steam, units, cycle: { ...plant.steam.cycle, header: headerOf(bar / 10, 3_378) } })
  }
  const open = stand()
  at(199, open)
  open.run(20)
  expect(open.steam.cycle.header.mpa).toBeLessThan(18.5)
  // The safety valve of a unit that is shut in and not emptied, as one with a broken tube, does the same within 0.1 s, so only a hundredth of a second shows the end itself.
  const shut = stand()
  shut.orders['SG2.tubeBreak'] = true
  shut.run(30)
  const units = shut.steam.units.map((unit, index) => index === 1 ? { ...unit, generator: { ...unit.generator, mpa: 20.5 } } : unit)
  shut.steam = { ...shut.steam, units }
  expect(() => shut.step(0.01)).toThrow('Steam generator 2 passed 200 bar')
})

test('saved in the middle of a trip and read back, the steam side goes on as if it had never stopped', () => {
  const [unbroken, reopened] = [stand(), stand()]
  for (const plant of [unbroken, reopened]) { plant.run(5); plant.orders['CORE.tripOrder'] = true; plant.run(7) }
  reopened.steam = steamSchema.parse(JSON.parse(JSON.stringify(reopened.steam)))
  for (const plant of [unbroken, reopened]) plant.run(60)
  expect(JSON.stringify(reopened.steam)).toBe(JSON.stringify(unbroken.steam))
  // The header does not hold the steam of a bad guess either: what its pressure says is what its mass and heat say.
  const { header } = unbroken.steam.cycle
  expect(Math.abs(headerOf(header.mpa, headerH(header)).kg / header.kg - 1)).toBeLessThan(1e-6)
})

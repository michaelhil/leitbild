// Water and steam from 0.001 to 20.6 MPa and from 0 to 700 °C, by pressure and enthalpy.
//
// Source of every coefficient: the public release IAPWS R7-97(2012), "Industrial Formulation 1997 for the
// Thermodynamic Properties of Water and Steam" (IAPWS-IF97), its regions 1 (water), 2 (steam), 3 (both, near the
// critical point) and 4 (boiling line). The formulas are too slow to be asked 10,000 times a step, so a table of them is
// made once, when this file is loaded, and read by straight lines between its points. The test says how far the table
// is from the formulas. Units: MPa, °C, kJ/kg, kJ/kgK, m³/kg.

const gas = 0.461526, zeroC = 273.15

export interface Water { readonly t: number; readonly h: number; readonly s: number; readonly v: number }

const i1 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 8, 8, 21, 23, 29, 30, 31, 32]
const j1 = [-2, -1, 0, 1, 2, 3, 4, 5, -9, -7, -1, 0, 1, 3, -3, 0, 1, 3, 17, -4, 0, 6, -5, -2, 10, -8, -11, -6, -29, -31, -38, -39, -40, -41]
const n1 = [
  0.14632971213167, -0.84548187169114, -3.7563603672040, 3.3855169168385, -0.95791963387872, 0.15772038513228, -0.016616417199501, 8.1214629983568e-4,
  2.8319080123804e-4, -6.0706301565874e-4, -0.018990068218419, -0.032529748770505, -0.021841717175414, -5.2838357969930e-5, -4.7184321073267e-4,
  -3.0001780793026e-4, 4.7661393906987e-5, -4.4141845330846e-6, -7.2694996297594e-16, -3.1679644845054e-5, -2.8270797985312e-6, -8.5205128120103e-10,
  -2.2425281908000e-6, -6.5171222895601e-7, -1.4341729937924e-13, -4.0516996860117e-7, -1.2734301741641e-9, -1.7424871230634e-10,
  -6.8762131295531e-19, 1.4478307828521e-20, 2.6335781662795e-23, -1.1947622640071e-23, 1.8228094581404e-24, -9.3537087292458e-26,
]
const j0 = [0, 1, -5, -4, -3, -2, -1, 2, 3]
const n0 = [-9.6927686500217, 10.086655968018, -5.6087911283020e-3, 0.071452738081455, -0.40710498223928, 1.4240819171444, -4.3839511319450, -0.28408632460772, 0.021268463753307]
const i2 = [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 6, 6, 7, 7, 7, 8, 8, 9, 10, 10, 10, 16, 16, 18, 20, 20, 20, 21, 22, 23, 24, 24, 24]
const j2 = [0, 1, 2, 3, 6, 1, 2, 4, 7, 36, 0, 1, 3, 6, 35, 1, 2, 3, 7, 3, 16, 35, 0, 11, 25, 8, 36, 13, 4, 10, 14, 29, 50, 57, 20, 35, 48, 21, 53, 39, 26, 40, 58]
const n2 = [
  -1.7731742473213e-3, -0.017834862292358, -0.045996013696365, -0.057581259083432, -0.050325278727930, -3.3032641670203e-5, -1.8948987516315e-4,
  -3.9392777243355e-3, -0.043797295650573, -2.6674547914087e-5, 2.0481737692309e-8, 4.3870667284435e-7, -3.2277677238570e-5, -1.5033924542148e-3,
  -0.040668253562649, -7.8847309559367e-10, 1.2790717852285e-8, 4.8225372718507e-7, 2.2922076337661e-6, -1.6714766451061e-11, -2.1171472321355e-3,
  -23.895741934104, -5.9059564324270e-18, -1.2621808899101e-6, -0.038946842435739, 1.1256211360459e-11, -8.2311340897998, 1.9809712802088e-8,
  1.0406965210174e-19, -1.0234747095929e-13, -1.0018179379511e-9, -8.0882908646985e-11, 0.10693031879409, -0.33662250574171, 8.9185845355421e-25,
  3.0629316876232e-13, -4.2002467698208e-6, -5.9056029685639e-26, 3.7826947613457e-6, -1.2768608934681e-15, 7.3087610595061e-29, 5.5414715350778e-17, -9.4369707241210e-7,
]
const i3 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 8, 9, 9, 10, 10, 11]
const j3 = [0, 1, 2, 7, 10, 12, 23, 2, 6, 15, 17, 0, 2, 6, 7, 22, 26, 0, 2, 4, 16, 26, 0, 2, 4, 26, 1, 3, 26, 0, 2, 26, 2, 26, 2, 26, 0, 1, 26]
const n3 = [
  -15.732845290239, 20.944396974307, -7.6867707878716, 2.6185947787954, -2.8080781148620, 1.2053369696517, -8.4566812812502e-3, -1.2654315477714,
  -1.1524407806681, 0.88521043984318, -0.64207765181607, 0.38493460186671, -0.85214708824206, 4.8972281541877, -3.0502617256965, 0.039420536879154,
  0.12558408424308, -0.27999329698710, 1.3899799569460, -2.0189915023570, -8.2147637173963e-3, -0.47596035734923, 0.043984074473500, -0.44476435428739,
  0.90572070719733, 0.70522450087967, 0.10770512626332, -0.32913623258954, -0.50871062041158, -0.022175400873096, 0.094260751665092, 0.16436278447961,
  -0.013503372241348, -0.014834345352472, 5.7922953628084e-4, 3.2308904703711e-3, 8.0964802996215e-5, -1.6557679795037e-4, -4.4923899061815e-5,
]
const n3First = 1.0658070028513

/** Whole powers of a number from `low` to `high`, kept for the many terms that share them. */
const powersOf = (low: number, high: number) => {
  const held = new Float64Array(high - low + 1)
  const fill = (base: number): void => {
    held[-low] = 1
    for (let k = 1; k <= high; k++) held[k - low] = held[k - 1 - low]! * base
    for (let k = -1; k >= low; k--) held[k - low] = held[k + 1 - low]! / base
  }
  return { fill, of: (power: number): number => held[power - low]! }
}
const inPressure = powersOf(-1, 32), inTemperature = powersOf(-43, 58)

/** Region 1: water up to 350 °C. */
export const waterByFormula = (mpa: number, t: number): Water => {
  const kelvin = t + zeroC, pi = mpa / 16.53, tau = 1386 / kelvin
  inPressure.fill(7.1 - pi); inTemperature.fill(tau - 1.222)
  let g = 0, gp = 0, gt = 0
  for (let k = 0; k < n1.length; k++) {
    const n = n1[k]!, i = i1[k]!, j = j1[k]!, a = inPressure.of(i), b = inTemperature.of(j)
    g += n * a * b
    if (i > 0) gp -= n * i * inPressure.of(i - 1) * b
    gt += n * a * j * inTemperature.of(j - 1)
  }
  return { t, h: gas * kelvin * tau * gt, s: gas * (tau * gt - g), v: gas * kelvin * pi * gp / mpa / 1_000 }
}

/** Region 2: steam, up to the border with region 3. */
export const steamByFormula = (mpa: number, t: number): Water => {
  const kelvin = t + zeroC, tau = 540 / kelvin
  let g = Math.log(mpa), gt = 0, gp = 1 / mpa
  inTemperature.fill(tau)
  for (let k = 0; k < n0.length; k++) { const n = n0[k]!, j = j0[k]!; g += n * inTemperature.of(j); gt += n * j * inTemperature.of(j - 1) }
  inPressure.fill(mpa); inTemperature.fill(tau - 0.5)
  for (let k = 0; k < n2.length; k++) {
    const n = n2[k]!, i = i2[k]!, j = j2[k]!, a = inPressure.of(i), b = inTemperature.of(j)
    g += n * a * b
    gp += n * i * inPressure.of(i - 1) * b
    gt += n * a * j * inTemperature.of(j - 1)
  }
  return { t, h: gas * kelvin * tau * gt, s: gas * (tau * gt - g), v: gas * kelvin * gp / 1_000 }
}

/** Region 3 by density, as its formula is written, with the pressure and its slope over density. */
export const denseByDensity = (density: number, t: number): Water & { readonly mpa: number; readonly slope: number } => {
  const kelvin = t + zeroC, delta = density / 322, tau = 647.096 / kelvin
  inPressure.fill(delta); inTemperature.fill(tau)
  let f = n3First * Math.log(delta), fd = n3First / delta, fdd = -n3First / delta ** 2, ft = 0
  for (let k = 0; k < n3.length; k++) {
    const n = n3[k]!, i = i3[k]!, j = j3[k]!, a = inPressure.of(i), b = inTemperature.of(j)
    f += n * a * b
    if (i > 0) fd += n * i * inPressure.of(i - 1) * b
    if (i > 1) fdd += n * i * (i - 1) * inPressure.of(i - 2) * b
    if (j !== 0) ft += n * a * j * inTemperature.of(j - 1)
  }
  const rt = gas * kelvin
  return {
    t, h: rt * (tau * ft + delta * fd), s: gas * (tau * ft - f), v: 1 / density,
    mpa: density * rt * delta * fd / 1_000, slope: rt * (2 * delta * fd + delta ** 2 * fdd) / 1_000,
  }
}
/** Region 3 by pressure: the density is sought from a guess on the right side of the boiling line. */
export const denseByFormula = (mpa: number, t: number, guess: number): Water => {
  let density = guess
  for (let k = 0; k < 60; k++) {
    const at = denseByDensity(density, t), change = (mpa - at.mpa) / at.slope
    density += Math.max(-30, Math.min(30, change))
    if (Math.abs(change) < 1e-8) return denseByDensity(density, t)
  }
  throw new Error(`No density of water found at ${mpa} MPa and ${t} °C`)
}

/** Region 4: the pressure at which water of this temperature boils. */
export const boilingMpaByFormula = (t: number): number => {
  const kelvin = t + zeroC, theta = kelvin - 0.23855557567849 / (kelvin - 650.17534844798)
  const a = theta * theta + 1167.0521452767 * theta - 724213.16703206
  const b = -17.073846940092 * theta * theta + 12020.824702470 * theta - 3232555.0322333
  const c = 14.915108613530 * theta * theta - 4823.2657361591 * theta + 405113.40542057
  return (2 * c / (-b + Math.sqrt(b * b - 4 * a * c))) ** 4
}
/** Region 4 the other way round. */
export const boilingCByFormula = (mpa: number): number => {
  const beta = mpa ** 0.25
  const e = beta * beta - 17.073846940092 * beta + 14.915108613530
  const f = 1167.0521452767 * beta * beta + 12020.824702470 * beta - 4823.2657361591
  const g = -724213.16703206 * beta * beta - 3232555.0322333 * beta + 405113.40542057
  const d = 2 * g / (-f - Math.sqrt(f * f - 4 * e * g))
  return (650.17534844798 + d - Math.sqrt((650.17534844798 + d) ** 2 - 4 * (-0.23855557567849 + 650.17534844798 * d))) / 2 - zeroC
}
/** Where region 2 begins above 350 °C, as a temperature. */
const borderC = (mpa: number): number => 572.54459862746 + Math.sqrt((mpa - 13.918839778870) / 1.0192970039326e-3) - zeroC

const denseFromMpa = 16.529164252605, leastMpa = 0.001, mostMpa = 20.6, hottestC = 700

/** Water or steam at a pressure and a temperature by the formulas, for one side of the boiling line. */
const byFormula = (steam: boolean, mpa: number, t: number, guess: number): Water =>
  steam ? mpa > denseFromMpa && t < borderC(mpa) ? denseByFormula(mpa, t, guess) : steamByFormula(mpa, t)
    : t > 350 ? denseByFormula(mpa, t, guess) : waterByFormula(mpa, t)

// The table: rows at equal steps of the fourth root of pressure, along which the boiling temperature is nearly straight.
// In a row, water runs from the boiling line down to 0 °C and steam from it up to 700 °C, close together near the line,
// where the curves bend most: point j stands at (j / last)² of the way.
const rowCount = 280, waterLast = 23, steamLast = 47, columns = waterLast + 1 + steamLast + 1
const rootLeast = leastMpa ** 0.25, rootStep = (mostMpa ** 0.25 - rootLeast) / (rowCount - 1)
const tTable = new Float64Array(rowCount * columns), vTable = new Float64Array(rowCount * columns), sTable = new Float64Array(rowCount * columns)
const boilingT = new Float64Array(rowCount), waterH = new Float64Array(rowCount), steamH = new Float64Array(rowCount), coldH = new Float64Array(rowCount), hotH = new Float64Array(rowCount)
const waterV = new Float64Array(rowCount), steamV = new Float64Array(rowCount)

const fillSide = (row: number, steam: boolean, mpa: number, line: Water, far: number): void => {
  const last = steam ? steamLast : waterLast, first = steam ? row * columns + waterLast + 1 : row * columns
  let at = line, slope = steam ? 0.05 : 0.2
  for (let j = 0; j <= last; j++) {
    const wanted = line.h + (far - line.h) * (j / last) ** 2
    let before = at
    for (let k = 0; k < 40 && Math.abs(wanted - at.h) > 1e-7; k++) {
      const next = byFormula(steam, mpa, Math.max(0, at.t + (wanted - at.h) * slope), 1 / at.v)
      if (next.h !== at.h) slope = (next.t - at.t) / (next.h - at.h)
      before = at
      at = next
    }
    if (Math.abs(wanted - at.h) > 1e-4) throw new Error(`The steam table has no point at ${mpa} MPa and ${wanted} kJ/kg, near ${before.t} °C`)
    tTable[first + j] = at.t; vTable[first + j] = at.v; sTable[first + j] = at.s
  }
}
{
  let waterGuess = 600, steamGuess = 100
  for (let row = 0; row < rowCount; row++) {
    const mpa = (rootLeast + row * rootStep) ** 4, t = boilingCByFormula(mpa), dense = mpa > denseFromMpa
    const water = dense ? denseByFormula(mpa, t, waterGuess) : waterByFormula(mpa, t), steam = dense ? denseByFormula(mpa, t, steamGuess) : steamByFormula(mpa, t)
    waterGuess = 1 / water.v; steamGuess = 1 / steam.v
    boilingT[row] = t; waterH[row] = water.h; steamH[row] = steam.h; waterV[row] = water.v; steamV[row] = steam.v
    coldH[row] = waterByFormula(mpa, 0).h; hotH[row] = steamByFormula(mpa, hottestC).h
    fillSide(row, false, mpa, water, coldH[row]!)
    fillSide(row, true, mpa, steam, hotH[row]!)
  }
}

let rowBelow = 0, rowShare = 0
/** Finds the two rows a pressure lies between. */
const seekRow = (mpa: number): void => {
  if (!(mpa >= leastMpa && mpa <= mostMpa)) throw new Error(`Water or steam at ${(mpa * 10).toFixed(2)} bar is outside the steam table, which runs from 0.01 to 206 bar`)
  const place = (Math.sqrt(Math.sqrt(mpa)) - rootLeast) / rootStep
  rowBelow = Math.min(rowCount - 2, Math.floor(place)); rowShare = place - rowBelow
}
const between = (table: Float64Array): number => table[rowBelow]! + rowShare * (table[rowBelow + 1]! - table[rowBelow]!)
const between2 = (table: Float64Array, column: number): number => { const at = rowBelow * columns + column, low = table[at]!; return low + rowShare * (table[at + columns]! - low) }

const tooHot = (h: number): Error => new Error(`Steam of ${h.toFixed(0)} kJ/kg is hotter than ${hottestC} °C, where the steam table ends`)
const tooCold = (h: number): Error => new Error(`Water of ${h.toFixed(0)} kJ/kg is colder than 0 °C, where the steam table ends`)

/** The boiling line at one pressure. */
export interface Boiling { readonly t: number; readonly waterH: number; readonly steamH: number; readonly waterV: number; readonly steamV: number }
export const boilingAt = (mpa: number): Boiling => { seekRow(mpa); return { t: between(boilingT), waterH: between(waterH), steamH: between(steamH), waterV: between(waterV), steamV: between(steamV) } }
export const boilingC = (mpa: number): number => { seekRow(mpa); return between(boilingT) }
/** The pressure at which water of this temperature boils, as the table has it. */
export const boilingMpa = (t: number): number => {
  if (!(t >= boilingT[0]! && t <= boilingT[rowCount - 1]!)) throw new Error(`Water of ${t.toFixed(0)} °C has no boiling pressure in the steam table`)
  let low = 0, high = rowCount - 1
  while (high - low > 1) { const middle = (low + high) >> 1; if (boilingT[middle]! <= t) low = middle; else high = middle }
  return (rootLeast + (low + (t - boilingT[low]!) / (boilingT[high]! - boilingT[low]!)) * rootStep) ** 4
}

/** The pressure at which water that boils there holds this enthalpy: that of a tank of boiling water. */
export const boilingMpaOfWater = (h: number): number => {
  if (!(h >= waterH[0]! && h <= waterH[rowCount - 1]!)) throw new Error(`Water of ${h.toFixed(0)} kJ/kg has no boiling pressure in the steam table`)
  let low = 0, high = rowCount - 1
  while (high - low > 1) { const middle = (low + high) >> 1; if (waterH[middle]! <= h) low = middle; else high = middle }
  return (rootLeast + (low + (h - waterH[low]!) / (waterH[high]! - waterH[low]!)) * rootStep) ** 4
}

/** Water, steam or both at a pressure and an enthalpy. */
export const waterAt = (mpa: number, h: number): Water & { /** Steam share; below 0 is water, above 1 superheated steam. */ readonly x: number } => {
  seekRow(mpa)
  const hw = between(waterH), hs = between(steamH), x = (h - hw) / (hs - hw)
  if (x >= 0 && x <= 1) {
    const sw = between2(sTable, 0), ss = between2(sTable, waterLast + 1), vw = between(waterV)
    return { t: between(boilingT), h, x, s: sw + x * (ss - sw), v: vw + x * (between(steamV) - vw) }
  }
  const steam = x > 1, last = steam ? steamLast : waterLast, first = steam ? waterLast + 1 : 0
  const line = steam ? hs : hw, span = (steam ? between(hotH) : between(coldH)) - line, way = (h - line) / span
  if (way > 1) throw steam ? tooHot(h) : tooCold(h)
  const j = Math.min(last - 1, Math.floor(Math.sqrt(way) * last)), from = (j / last) ** 2, share = (way - from) / (((j + 1) / last) ** 2 - from)
  const read = (table: Float64Array): number => { const low = between2(table, first + j); return low + share * (between2(table, first + j + 1) - low) }
  return { t: read(tTable), h, x, s: read(sTable), v: read(vTable) }
}

/** The enthalpy at a pressure and an entropy: where an ideal expansion ends. */
export const enthalpyOfEntropy = (mpa: number, s: number): number => {
  seekRow(mpa)
  const hw = between(waterH), hs = between(steamH), sw = between2(sTable, 0), ss = between2(sTable, waterLast + 1)
  if (s <= ss) { if (s < sw) throw new Error('An expansion ended in water below boiling'); return hw + (s - sw) / (ss - sw) * (hs - hw) }
  let low = 0, high = steamLast
  if (s > between2(sTable, waterLast + 1 + high)) throw tooHot(between(hotH))
  while (high - low > 1) { const middle = (low + high) >> 1; if (between2(sTable, waterLast + 1 + middle) <= s) low = middle; else high = middle }
  const from = between2(sTable, waterLast + 1 + low), share = low + (s - from) / (between2(sTable, waterLast + 1 + high) - from)
  const way = (low / steamLast) ** 2 + (share - low) * ((high / steamLast) ** 2 - (low / steamLast) ** 2)
  return hs + way * (between(hotH) - hs)
}

/** The enthalpy of water at a pressure and a temperature up to boiling, and how it grows with temperature. */
export const waterOfTemperature = (mpa: number, t: number): { readonly h: number; readonly perK: number } => {
  seekRow(mpa)
  const hw = between(waterH), span = between(coldH) - hw, boiling = between(boilingT)
  if (t > boiling + 1e-6) throw new Error(`Water of ${t.toFixed(1)} °C boils at ${(mpa * 10).toFixed(1)} bar, where it should be water only`)
  let low = 0, high = waterLast
  while (high - low > 1) { const middle = (low + high) >> 1; if (between2(tTable, middle) >= t) low = middle; else high = middle }
  const from = between2(tTable, low), perK = span * ((high / waterLast) ** 2 - (low / waterLast) ** 2) / (between2(tTable, high) - from)
  return { h: hw + span * (low / waterLast) ** 2 + (t - from) * perK, perK }
}

/** One pressure's own line through the table, for the many places in a steam generator that share a pressure. */
export interface Isobar { mpa: number; t: number; waterH: number; steamH: number; waterV: number; steamV: number; coldSpan: number; hotSpan: number; readonly ts: Float64Array; readonly vs: Float64Array }
export const newIsobar = (): Isobar => ({ mpa: 0, t: 0, waterH: 0, steamH: 0, waterV: 0, steamV: 0, coldSpan: 0, hotSpan: 0, ts: new Float64Array(columns), vs: new Float64Array(columns) })
export const setIsobar = (line: Isobar, mpa: number): void => {
  seekRow(mpa)
  line.mpa = mpa; line.t = between(boilingT)
  line.waterH = between(waterH); line.steamH = between(steamH); line.waterV = between(waterV); line.steamV = between(steamV)
  line.coldSpan = between(coldH) - line.waterH; line.hotSpan = between(hotH) - line.steamH
  const low = rowBelow * columns, share = rowShare, { ts, vs } = line
  for (let k = 0; k < columns; k++) {
    const t = tTable[low + k]!, v = vTable[low + k]!
    ts[k] = t + share * (tTable[low + columns + k]! - t); vs[k] = v + share * (vTable[low + columns + k]! - v)
  }
}

/** What `onIsobar` found, in one place that is used over and over, since it is asked thousands of times a step. */
export const found = { t: 0, v: 0, x: 0, /** Kelvin for each kJ/kg, here. */ perH: 0, /** The enthalpies between which `perH` holds. */ fromH: 0, toH: 0 }
const waterWay = Float64Array.from({ length: waterLast + 1 }, (_, j) => (j / waterLast) ** 2), steamWay = Float64Array.from({ length: steamLast + 1 }, (_, j) => (j / steamLast) ** 2)
export const onIsobar = (line: Isobar, h: number): void => {
  const x = (h - line.waterH) / (line.steamH - line.waterH)
  found.x = x
  if (x >= 0 && x <= 1) { found.t = line.t; found.v = line.waterV + x * (line.steamV - line.waterV); found.perH = 0; found.fromH = line.waterH; found.toH = line.steamH; return }
  const steam = x > 1, last = steam ? steamLast : waterLast, first = steam ? waterLast + 1 : 0, ways = steam ? steamWay : waterWay
  const edge = steam ? line.steamH : line.waterH, span = steam ? line.hotSpan : line.coldSpan, way = (h - edge) / span
  if (!(way <= 1)) throw steam ? tooHot(h) : tooCold(h)
  const j = Math.min(last - 1, Math.floor(Math.sqrt(way) * last)), a = first + j, from = ways[j]!, wide = ways[j + 1]! - from, share = (way - from) / wide
  const t = line.ts[a]!, dt = line.ts[a + 1]! - t, v = line.vs[a]!
  found.t = t + share * dt; found.v = v + share * (line.vs[a + 1]! - v); found.perH = dt / (wide * span)
  const near = edge + from * span, far = near + wide * span
  found.fromH = steam ? near : far; found.toH = steam ? far : near
}

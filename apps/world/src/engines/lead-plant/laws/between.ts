// What the page "Between hot and frozen" says of a shut-down unit: which limit comes first, when, and why.

/** What the page reads, by the path of the graph. */
export const betweenPaths = [
  'COLD.coldestLead', 'COLD.hottestLead', 'HOT.temperature', 'COLD.hoursToCold', 'COLD.hoursToHot', 'COLD.hoursToColdHeld', 'COLD.hoursToHotHeld', 'CORE.thermalPower', 'CORE.decayHeat', 'VESSEL.heaterPower', 'COLD.heatToWater', 'RVAC.heat', 'COLD.heatSum', 'DMP.position', 'DMP.positionDemand', 'DMP.hoursToSprings', 'DMP.stuck', 'COLD.hoursReckoned', 'BUSA.energized', 'BUSB.energized',
] as const
export type Between = Readonly<Record<typeof betweenPaths[number], number>>
/** So many hours and more: no limit in sight (sim/physics/between-walls.ts). */
export const noneInSight = 99

/** So long after a trip hot lead still mixes with the rest, and a reckoning that takes all lead as one lump jumps from one answer to the other. */
export const mixesForH = 0.5
export const mixesWords = 'In the first half hour after a trip hot lead still mixes with the rest, and the hours to a limit are not known yet.'
/** Seen: 2 to 3 minutes (tests/lfr-1-after-trip.test.ts). From a cold pool of 493 to 533 °C at the trip, instead of 420: 37 to 117 minutes. With one steam generator isolated, 9 to 13 minutes: the lead behind it was as hot as the core outlet. */
export const ordinaryWords = 'In an ordinary trip that lasts up to three minutes. After a trip from hotter lead, or with a steam generator isolated, it lasts longer: up to two hours, while feedwater flows.'

/** Whole hours, never rounded up: "about 16" has to pass where a procedure asks for 16. */
export const hoursWords = (hours: number): string => hours < 1 ? 'in less than an hour' : hours < 2 ? 'in about an hour' : `in about ${Math.floor(hours)} hours`

/** Held against runs to the limit (tests/lfr-1-after-trip.test.ts and tests/lfr-1.long.ts). */
export const howGoodWords = (now: Between): string => Math.min(now['COLD.hoursToCold'], now['COLD.hoursToHot']) >= noneInSight || Math.min(now['COLD.hoursToCold'], now['COLD.hoursToHot']) === 0 ? '' : 'The hours are reckoned. In our runs the limit came a little later than said.'

/**
 * At which time the nearer limit comes, beside the hours until then: they are fewer at every look, and only this tells a person whether
 * anything has changed. Seen over four hours without power: it moved by less than an hour. `at` says a time so many hours from now.
 */
export const limitAtWords = (now: Between, shutDownForH: number, at: (hours: number) => string): string => {
  const hours = Math.min(now['COLD.hoursToCold'], now['COLD.hoursToHot'])
  return now['COLD.hoursReckoned'] !== 1 || hours <= 0 || hours >= noneInSight || shutDownForH < mixesForH ? ''
    : `That is at about ${at(hours)}. At a later look the hours are fewer and this time is about the same, as long as nothing is changed. Another setting of the dampers, and power or lead pumps that go or come back, change it at once.`
}

/** An hour of the log sheet, as far as it is needed here. */
export interface LookedBack { readonly hoursAgo: number; readonly coldestC: number; readonly hottestC: number }
/** So far back the page looks: as long as the scene without power lasts. */
export const lookBackH = 48
/** How cold and how hot the lead was lately. `lines` are the hours since the shutdown, the latest first. In the first hour of every trip some lead passes the hot limit: that is said, so that nobody takes it for a fault. */
export const lookBackWords = (now: Pick<Between, 'COLD.coldestLead' | 'COLD.hottestLead'>, lines: ReadonlyArray<LookedBack>, coldC: number, hotC: number): string => {
  const since = lines.at(-1)?.hoursAgo ?? 0, all = since < lookBackH, seen = lines.filter(({ hoursAgo }) => hoursAgo <= lookBackH)
  const cold = Math.min(now['COLD.coldestLead'], ...seen.map(({ coldestC }) => coldestC)), hot = Math.max(now['COLD.hottestLead'], ...seen.map(({ hottestC }) => hottestC))
  const laterC = Math.max(now['COLD.hottestLead'], ...lines.slice(0, -1).map(({ hottestC }) => hottestC)), ordinary = all && hot > hotC && laterC <= hotC
  const when = !all ? 'In the last two days' : since < 1 ? 'Since the shutdown, less than an hour ago,' : `Since the shutdown, ${since.toFixed(1)} hours ago,`
  return `${when} the coldest lead was ${Math.round(cold)} °C${cold < coldC ? `, under the limit of ${coldC} °C` : ''}. The hottest outside the hot pool was ${Math.round(hot)} °C${hot > hotC ? `, over the limit of ${hotC} °C` : ''}.${ordinary ? ' That was in the first hour. In the first minutes after every trip some lead gets that hot.' : ''}`
}

/** Where the lead goes if a person winds the dampers back at once to what is asked for now: the second reckoning, without the springs. */
export const heldWords = (read: (path: 'COLD.hoursToColdHeld' | 'COLD.hoursToHotHeld' | 'DMP.positionDemand') => number): string => {
  const cold = read('COLD.hoursToColdHeld'), hot = read('COLD.hoursToHotHeld'), back = `Wound back to ${Math.round(read('DMP.positionDemand'))} % by a person, they`
  return Math.min(cold, hot) >= noneInSight ? `${back} would keep the lead between its limits for four days.` : `${back} would let the lead get too ${cold < hot ? 'cold' : 'hot'} ${hoursWords(Math.min(cold, hot))} from now.`
}
/** What the reckoning takes to change by itself: springs open the dampers when the batteries are empty. */
export const springsWords = (now: Between): string => now['COLD.hoursReckoned'] !== 1 || now['DMP.hoursToSprings'] >= noneInSight ? ''
  : now['DMP.hoursToSprings'] === 0 ? `The batteries are empty. ${now['DMP.stuck'] === 1 ? 'The air dampers do not go where they are asked to.' : 'No motor moves the air dampers: a person on the spot winds them to what is asked for, in up to ten minutes.'}`
  : `The batteries are empty ${now['DMP.hoursToSprings'] < 1 ? hoursWords(now['DMP.hoursToSprings']) : hoursWords(Math.round(now['DMP.hoursToSprings']))}. Springs then open the air dampers fully, whatever was asked for before. The hours above count on that.${now['DMP.positionDemand'] < 100 ? ` ${heldWords(path => now[path])}` : ''}`

/** `coldC` and `hotC` are the two limits. Past one of them it asks for another position only while the lead goes on the wrong way and the dampers follow. */
export const nearerLimit = (now: Between, coldC: number, hotC: number, shutDownForH: number): string => {
  if (now['COLD.hoursReckoned'] !== 1) return 'The reactor makes heat. This page is for the time after a trip, while it makes none.'
  const cold = now['COLD.hoursToCold'], hot = now['COLD.hoursToHot'], sum = Math.round(now['COLD.heatSum'])
  const balance = sum === 0 ? '' : sum < 0 ? ` It now loses ${-sum} kW more than it gets.` : ` It now gets ${sum} kW more than it loses.`
  if (now['COLD.coldestLead'] < coldC) return `The coldest lead is below ${coldC} °C already.${balance}${sum < 0 && now['DMP.stuck'] !== 1 && now['DMP.position'] > 0 ? ' Close the air dampers further, and look at the hours again.' : ''}`
  if (now['COLD.hottestLead'] > hotC && shutDownForH < mixesForH) return `The hottest lead outside the hot pool is above ${hotC} °C. ${ordinaryWords}${balance}`
  if (now['COLD.hottestLead'] > hotC) return `The hottest lead outside the hot pool is above ${hotC} °C already.${balance}${sum > 0 && now['DMP.stuck'] !== 1 && now['DMP.position'] < 100 ? ' Open the air dampers further, and look at the hours again.' : ''}`
  if (shutDownForH < mixesForH) return `${mixesWords}${balance}`
  if (cold >= noneInSight && hot >= noneInSight) return now['BUSA.energized'] === 1 || now['BUSB.energized'] === 1
    ? 'There is power. With everything left as it is, feedwater and heaters keep the lead away from both limits for the next four days.'
    : 'With everything left as it is, the lead reaches neither limit in the next four days.'
  const first = cold < hot ? `too cold (${coldC} °C) ${hoursWords(cold)}` : `too hot (${hotC} °C) ${hoursWords(hot)}`
  // Falling decay heat can turn lead that still warms into lead that gets too cold, and cools it more than the balance of now tells: so the page names both, and makes neither the cause of the hours.
  const falls = cold < hot ? ' Decay heat falls all the time.' : ''
  const turns = cold < hot ? sum > 0 : sum < 0
  return `With everything left as it is, the lead ${turns ? `first ${sum > 0 ? 'warms' : 'cools'}, and then ` : ''}gets ${first}.${balance}${falls}`
}

import { factsNow, leadState, partWasTooHot, type Fact } from '../../src/engines/lead-plant/laws/list.ts'
import { evaluateCondition, type Condition, type PlantInstance, type VariablePath } from '../../src/engines/lead-plant/laws/plant-kit.ts'
import { units } from '../../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../../src/engines/lead-plant/laws/plant/values.ts'
import { coldestLead, coldPlaces } from '../../src/engines/lead-plant/laws/projection.ts'
import type { UnitSave } from '../../src/engines/lead-plant/laws/sim/saves.ts'

// Everything a shut-down unit says in words, sentence by sentence, held against the plant's own numbers at that second.
// A sentence nobody has written a check for counts as wrong, so that no new one slips in unread. Only the alarms about gas
// and steam may say what no check knows yet.

type Unit = PlantInstance & { readonly protection: NonNullable<PlantInstance['protection']> }
type Read = (path: string) => number
type Where = 'title' | 'lead' | 'list' | 'function' | 'alarm'
export interface Line { readonly where: Where; readonly text: string; /** An alarm about gas or steam: its words are held against the plant where a check knows them, and not all are known. */ readonly besides?: boolean }

type Tree = { readonly status: string; readonly meaning: string } | { readonly condition: Condition; readonly yes: Tree; readonly no: Tree }
/** The unit's title, its coldest lead, the list, what each safety function means now, and the alarms that stand; or, for readings nobody ran to, every alarm whose reason holds, and the list of a unit that has been shut down for three days. */
export const linesOf = (unit: Unit, alarms: 'standing' | 'reasons' = 'standing', list: ReadonlyArray<Fact> = factsNow(unit, leadState(unit)!, partWasTooHot(unit), 72)): ReadonlyArray<Line> => {
  const { plant, runtime, protection } = unit
  const holds = (condition: Condition): boolean => evaluateCondition({ system: plant, runtime, condition }).matches
  const judge = (tree: Tree): string => 'status' in tree ? tree.meaning : judge(holds(tree.condition) ? tree.yes : tree.no)
  const mode = plant.automation.operatingModes.find(({ condition }) => holds(condition as Condition))!
  return [
    { where: 'title', text: mode.label }, { where: 'title', text: mode.shortLabel ?? mode.label },
    { where: 'lead', text: `Coldest lead ${coldestLead(path => Number(runtime.readVariable(path as VariablePath)))}.` },
    ...list.map(({ text }) => ({ where: 'list' as const, text })),
    ...plant.automation.safetyFunctions.map(({ tree }) => ({ where: 'function' as const, text: judge(tree as Tree) })),
    ...(alarms === 'standing' ? protection.snapshot().alarms.filter(({ active }) => active)
      : plant.automation.rules.filter(rule => rule.ruleClass === 'alarm' && rule.clearCondition === undefined && holds(rule.condition)).map(({ effects }) => effects[0] as { readonly title: string; readonly message: string; readonly annunciator?: { readonly system?: string } })).flatMap(({ title, message, annunciator }) => {
      const besides = ['gas', 'steam'].includes(annunciator?.system ?? '')
      return [{ where: 'alarm' as const, text: `${title}.`, besides }, { where: 'alarm' as const, text: message, besides }]
    }),
  ]
}

/** An order, a promise or a goal: the list, the titles and the safety functions have none. What to do stands in the procedure. That something "was set" is a fact. */
const notAFact = /\b(?:start|give|take|close(?! to)|open the|cut|isolate|put|(?<!were )set|see that|wait|watch|trip the|ask for|do it|send|leave|should|goal|by itself|by themselves|within (?:about|a|half|minutes)|on its way(?! to \d)|to do about)\b/iu

const live = (read: Read, bus: 'A' | 'B'): boolean => read(`BUS${bus}.energized`) === 1
const noPower = (read: Read): boolean => !live(read, 'A') && !live(read, 'B')
const running = (read: Read): ReadonlyArray<number> => units.filter(unit => read(`LP${unit}.driven`) === 1)
const broken = (read: Read, unit: number): boolean => read(`SG${unit}.tubeBreak`) === 1
/** What an alarm of one steam generator can find wrong with it for good. */
const foundIn = { 'broken tube': 'tubeBreak', 'stuck feedwater valve': 'stuckBehindSecond', 'stuck safety valve': 'safetyValveStuck' }
const unfound = (read: Read, unit: number): boolean => Object.values(foundIn).every(path => read(`SG${unit}.${path}`) !== 1)
const leaking = (read: Read): boolean => units.some(unit => read(`SG${unit}.tubeLeaks`) === 1 || read(`SG${unit}.tubeBroken`) === 1)
const numbers = (text: string): ReadonlyArray<number> => [...text.matchAll(/\d+/gu)].map(([one]) => Number(one))
const near = (shown: number, is: number, by = 0.51): boolean => Math.abs(shown - is) <= by
/** The hours are reckoned once a minute, and said in whole ones that are never too many. */
const hoursFit = (said: string, hours: number): boolean => said === 'less than an hour' ? hours < 1.05 : said === 'about an hour' ? hours > 0.95 && hours < 2.05 : near(Number(/\d+/u.exec(said)![0]) + 0.5, hours, 0.55)
const coldestTube = (read: Read): number => Math.min(...units.map(unit => read(`SG${unit}.coldestTubeTemperature`)))
/** Who set the dampers, by the orders themselves. */
const setter = (read: Read): string => read('DMP.openedBySprings') === 1 ? 'by the springs' : read('DMP.openedByHeat') === 1 ? 'by heat' : read('DMP.setByPerson') === 1 ? 'by a person' : 'when the session began'
/** It says how the plant is built, or what holds under a condition it names itself. */
const always = (): boolean => true

type Check = (read: Read, found: RegExpExecArray) => boolean
/** Each sentence, whole, with what has to be so. Whether a pump can start, a heater can heat or a diesel can run is read from the plant, never from the sentence. */
export const claims: ReadonlyArray<readonly [RegExp, Check]> = [
  // Titles.
  [/^Shut down, lead close to freezing$|^Lead near freezing\.?$/u, read => read('COLD.coldestLead') < 350 || coldestTube(read) <= 335],
  [/^(?:Shut down, l|L)ead too cold$/u, read => read('COLD.coldestLead') < 380], [/^(?:Shut down, l|L)ead too hot$/u, read => read('COLD.temperature') > 480], [/^Lead too hot after the trip\.$|^Lead outside the hot pool is above 480 °C\.$/u, read => read('COLD.hottestLead') > 480],
  [/^Cold pool too hot after the trip\.$|^The cold pool is above 480 °C: all of its lead, and not only some behind the steam generators\.$/u, read => read('COLD.temperature') > 480], [/^After a trip at low load that lasts up to two hours, while feedwater cools it\.$/u, always],
  [/^(?:Shut down, lead c|C|Lead c)ools too fast\.?$/u, read => read('COLD.changePerHour') < -45], [/^(?:Shut down, lead g|G)ets too cool$/u, read => read('COLD.temperature') < 390 && read('COLD.changePerHour') < -10],
  [/^(?:Shut down, lead at )?380 to 410 °C$/u, read => read('COLD.temperature') >= 380 && read('COLD.temperature') <= 410], [/^(?:Shut down, lead cools|Lead cools)$|^The lead has cooled over the last minutes\.$/u, read => read('COLD.changePerHour') <= -1],
  [/^Shut down, lead hardly warms or cools$|^Hardly changes$|^The lead has warmed or cooled by less than 1 °C an hour over the last minutes\.$/u, read => Math.abs(read('COLD.changePerHour')) < 1],
  [/^(?:Shut down, lead w|W)arms, water flows$|^The lead has warmed over the last minutes, and feedwater flows\.$/u, read => read('COLD.changePerHour') >= 1 && read('FWH.flow') > 0.1],
  [/^Shut down, lead warms, no feedwater$|^Warms, no water$|^The lead has warmed over the last minutes, and no feedwater flows\.$/u, read => read('COLD.changePerHour') >= 1 && read('FWH.flow') <= 0.1],
  // The list, and what the safety functions share with it.
  [/^Both banks of shutdown rods are in\.$|^Both banks are in: the reactor stays shut down, also when the lead gets cold\.$/u, read => read('CORE.rodsIn') === 1], [/^A bank (?:of shutdown rods )?is not in\.$/u, read => read('CORE.rodsIn') !== 1],
  [/^Neutron power is below 5 %, but/u, read => read('CORE.neutronPower') < 5], [/^A bank is not in, and neutron power is 5 % or more\.$/u, read => read('CORE.rodsIn') !== 1 && read('CORE.neutronPower') >= 5],
  [/^Both buses have power\.$/u, read => live(read, 'A') && live(read, 'B')], [/^Bus ([AB]) has no power\.$|^Bus ([AB]) without power\.$/u, (read, [, one, other]) => !live(read, (one ?? other) as 'A' | 'B')],
  [/^No bus has power\.$|^No bus has power: no pump and no lead heater gets any\.$/u, read => noPower(read) && running(read).length === 0 && read('VESSEL.heaterPower') === 0],
  [/^One bus has no power: its four lead pumps and its sea pump get none\.$/u, read => live(read, 'A') !== live(read, 'B') && running(read).every(unit => live(read, unit % 2 === 1 ? 'A' : 'B'))],
  [/^All lead pumps run\.$/u, read => running(read).length === 8], [/^No lead pump runs\.$/u, read => running(read).length === 0], [/^All other lead pumps run\.$/u, read => units.every(unit => running(read).includes(unit) !== broken(read, unit))],
  [/^Lead pumps? ([\d, and]+) stands?\.$/u, (read, [, some]) => String(numbers(some!)) === String(units.filter(unit => !running(read).includes(unit) && !broken(read, unit)))],
  [/^Lead pumps? ([\d, and]+) stands? beside a broken tube\.$/u, (read, [, some]) => String(numbers(some!)) === String(units.filter(unit => !running(read).includes(unit) && broken(read, unit)))],
  // Just back in service: that it fills, and that it gets no water meanwhile.
  [/^(?:Steam generators? ([\d, and]+)|All eight steam generators) fills? with steam first\.$/u, (read, [, some]) => String(some === undefined ? units : numbers(some)) === String(units.filter(unit => read(`SG${unit}.filling`) === 1))],
  [/^That takes 3 to 6 minutes, and no water flows to (?:it|them) until then\.$/u, read => units.some(unit => read(`SG${unit}.filling`) === 1) && units.every(unit => read(`SG${unit}.filling`) !== 1 || read(`SG${unit}.feedFlow`) === 0)],
  [/^All steam generators are in service\.$/u, read => units.every(unit => read(`SG${unit}.isolated`) !== 1 && read(`SG${unit}.isolate`) !== 1)],
  [/^All eight steam generators are isolated, and no alarm that stands names a fault in them\.$/u, read => units.every(unit => read(`SG${unit}.isolated`) === 1 && unfound(read, unit))],
  [/^Steam generators? ([\d, and]+) (?:is|are) isolated, and no alarm that stands names a fault in (?:it|them)\.$/u, (read, [, some]) => String(numbers(some!)) === String(units.filter(unit => read(`SG${unit}.isolated`) === 1 && unfound(read, unit)))],
  [/^Steam generator (\d) is isolated because of (?:a (broken tube)|a (stuck feedwater valve)|a (stuck safety valve)|and| )+\.$/u, (read, [all, unit]) => read(`SG${unit}.isolated`) === 1 && (Object.entries(foundIn) as Array<[string, string]>).every(([words, path]) => all.includes(words) === (read(`SG${unit}.${path}`) === 1))],
  [/^Steam generators? ([\d, and]+) (?:is|are) being isolated\.$|^All eight steam generators are being isolated\.$/u, (read, [, some]) => String(some === undefined ? units : numbers(some)) === String(units.filter(unit => read(`SG${unit}.isolate`) === 1 && read(`SG${unit}.isolated`) !== 1 && read(`SG${unit}.steamValveStuck`) !== 1))],
  // Told to isolate, with a steam valve that stands open: it is on neither of the two lists above.
  [/^Steam generator (\d) is not isolated: its steam valve does not shut\.$/u, (read, [, unit]) => read(`SG${unit}.steamValveStuck`) === 1 && read(`SG${unit}.isolate`) === 1 && read(`SG${unit}.isolated`) !== 1 && read(`SG${unit}.steamValvePosition`) > 0],
  [/^Somewhere lead is below 350 °C or a tube at 335 °C or less, and lead freezes at 327 °C\.$/u, read => read('COLD.coldestLead') < 350 || coldestTube(read) <= 335], [/^Somewhere lead is below 380 °C, and it freezes at 327 °C\.$/u, read => read('COLD.coldestLead') < 380],
  [/^The lead in the cold pool is above 480 °C\.$/u, read => read('COLD.temperature') > 480], [/^The lead has cooled by more than 45 °C an hour over the last minutes\.$/u, read => read('COLD.changePerHour') < -45],
  [/^The lead in the cold pool is below 390 °C, and all lead has cooled by more than 10 °C an hour over the last minutes\.$/u, read => read('COLD.temperature') < 390 && read('COLD.changePerHour') < -10],
  [/^The lead in the cold pool is between 380 °C and 410 °C\.$/u, read => read('COLD.temperature') >= 380 && read('COLD.temperature') <= 410], [/^The lead in the cold pool is at 410 °C or less\.$/u, read => read('COLD.temperature') <= 410],
  [/^The coldest lead is past the cold limit \(380 °C\)\.$/u, read => read('COLD.coldestLead') < 380], [/^The hottest lead outside the hot pool is past the hot limit \(480 °C\)\.$/u, read => read('COLD.hottestLead') > 480],
  [/^In the first half hour after a trip hot lead still mixes with the rest, and the hours to a limit are not known yet\.$|^In an ordinary trip that lasts up to three minutes\.$|^After a trip from hotter lead, or with a steam generator isolated, it lasts longer: up to two hours, while feedwater flows\.$/u, always],
  [/^With all settings as they are, the lead is reckoned to stay between its limits, 380 and 480 °C, for four days\.$/u, read => read('COLD.hoursToCold') === 99 && read('COLD.hoursToHot') === 99 && read('COLD.coldestLead') >= 380 && read('COLD.hottestLead') <= 480],
  [/^With all settings as they are, the lead is reckoned to get too cold \(380 °C\) in (.+)\.$/u, (read, [, said]) => read('COLD.hoursToCold') < read('COLD.hoursToHot') && hoursFit(said!, read('COLD.hoursToCold'))],
  [/^With all settings as they are, the lead is reckoned to get too hot \(480 °C\) in (.+)\.$/u, (read, [, said]) => read('COLD.hoursToHot') < read('COLD.hoursToCold') && hoursFit(said!, read('COLD.hoursToHot'))],
  [/^That counts on springs opening the air dampers fully when the batteries are empty\.$/u, read => read('DMP.hoursToSprings') > 0 && read('DMP.hoursToSprings') < 99 && read('DMP.positionDemand') < 100],
  [/^Wound back to (\d+) % by a person, they would keep the lead between its limits for four days\.$/u, (read, [, to]) => near(Number(to), read('DMP.positionDemand')) && read('COLD.hoursToColdHeld') === 99 && read('COLD.hoursToHotHeld') === 99],
  [/^Wound back to (\d+) % by a person, they would let the lead get too (cold|hot) in (.+) from now\.$/u, (read, [, to, side, said]) => near(Number(to), read('DMP.positionDemand')) && read(side === 'cold' ? 'COLD.hoursToColdHeld' : 'COLD.hoursToHotHeld') < read(side === 'cold' ? 'COLD.hoursToHotHeld' : 'COLD.hoursToColdHeld') && hoursFit(said!, read(side === 'cold' ? 'COLD.hoursToColdHeld' : 'COLD.hoursToHotHeld'))],
  [/^No part of the core is more than 20 °C above the mean\.$/u, read => read('CORE.outletSpread') <= 20], [/^Part of the core is more than 20 °C above the mean\.$/u, read => read('CORE.outletSpread') > 20],
  [/^The hottest cladding is at 600 °C or more\.$|^The cladding is too hot for long operation\.$|^Fuel cladding hot\.$|^The hottest cladding is above 600 °C, its limit for long operation\.$/u, read => read('CORE.claddingTemperature') >= 600], [/^The lead leaves the core at 590 °C or more\.$/u, read => read('CORE.outletTemperature') >= 590],
  [/^Part of the core was more than 20 °C above the mean before, and no lead pump, or not every one, is at full speed\.$/u, read => read('CORE.outletSpread') <= 20 && units.some(unit => read(`LP${unit}.speed`) < 0.95 * 450)],
  [/^The air dampers are (\d+) % open\.$/u, (read, [, open]) => near(Number(open), read('DMP.position')) && read('DMP.stuck') !== 1],
  [/^The air dampers are (\d+) % open and do not follow: they were set to (\d+) % (by heat|by the springs|by a person|when the session began)\.$/u, (read, [, open, to, who]) => near(Number(open), read('DMP.position')) && read('DMP.stuck') === 1 && near(Number(to), read('DMP.positionDemand')) && who === setter(read)],
  [/^With that the lead, too (cold|hot) already, (?:loses|gets) more heat than it (?:gets|loses)\.$/u, (read, [, side]) => side === 'cold' ? read('COLD.coldestLead') < 380 && read('COLD.heatSum') < 0 : read('COLD.hottestLead') > 480 && read('COLD.heatSum') > 0],
  [/^With that the lead is reckoned to get too (cold \(380 °C\)|hot \(480 °C\)) in less than 16 hours\.$/u, (read, [, side]) => side!.startsWith('cold') ? read('COLD.hoursToCold') < 16 && read('COLD.hoursToCold') < read('COLD.hoursToHot') : read('COLD.hoursToHot') < 16 && read('COLD.hoursToHot') <= read('COLD.hoursToCold')],
  [/^The air dampers are (\d+) % open, on their way to (\d+) %\.$/u, (read, [, open, to]) => near(Number(open), read('DMP.position')) && near(Number(to), read('DMP.positionDemand')) && read('DMP.stuck') !== 1],
  [/^The lead heaters are off\.$/u, read => read('VESSEL.heaterPower') < 0.5], [/^The lead heaters are on, with (\d+) kW\.$/u, (read, [, kw]) => near(Number(kw), read('VESSEL.heaterPower'))],
  [/^The trip stands\.$/u, read => read('CORE.tripOrder') === 1], [/^The trip is reset, and the shutdown rods stay in until they are drawn out\.$/u, read => read('CORE.tripOrder') !== 1 && read('RODS.draw') !== 1],
  [/^The unit stays shut down: a tube of steam generator (.+) is broken\.$/u, (read, [, some]) => numbers(some!).every(unit => broken(read, unit))], [/^The unit stays shut down: a bursting disc is open and cannot be shut\.$/u, read => read('RT.discOneBurst') === 1 || read('RT.discTwoBurst') === 1],
  // The title of a reactor that is on and gives next to nothing.
  [/^Reactor on, below 10 % power$|^On, below 10 %$/u, read => read('CORE.shutDown') !== 1 && read('CORE.neutronPower') <= 10],
  // The list of a start, and its title.
  [/^Starting up$/u, read => (read('CORE.starting') === 1 || read('TG.loadSetByTrip') === 1 && read('CORE.shutDown') !== 1) && read('CORE.tripOrder') !== 1], [/^Both banks of shutdown rods are out\.$/u, read => read('RODS.bankAInsertion') === 0 && read('RODS.bankBInsertion') === 0],
  [/^The (gravity|spring) bank is (\d+) % out\.$/u, (read, [, bank, out]) => { const really = 100 - read(bank === 'gravity' ? 'RODS.bankAInsertion' : 'RODS.bankBInsertion'); return Number(out) <= really && Number(out) > really - 1 && really < 100 }],
  [/^The drives draw them out, one bank after the other\.$/u, read => read('RODS.draw') === 1], [/^The drives hold them there\.$/u, read => read('RODS.draw') !== 1],
  [/^The regulating rods are ([\d.]+) % withdrawn, (on automatic|by hand)\.$/u, (read, [, out, how]) => near(Number(out), read('CORE.rodPosition'), 0.051) && (how === 'on automatic') === (read('CORE.rodsAutomatic') === 1)],
  [/^They were stopped, because the neutrons rose too fast\.$/u, read => read('CORE.rodsStopped') === 1],
  // The number is written as on the display; that it is the reading's own is held in lfr-1-start-up.test.ts.
  [/^The low-range count is (\d+) a second\.$/u, (read, [, count]) => near(Number(count), read('CORE.sourceRange')) && read('CORE.sourceRange') < 1e6],
  [/^The limit of the procedure is 0\.5\.$/u, read => read('CORE.startupRate') > 0.5 && read('CORE.wideRange') < 0.3], [/^From 0\.3 % power on the limit of the procedure is 0\.2\.$/u, read => read('CORE.startupRate') > 0.2 && read('CORE.wideRange') >= 0.3],
  [/^So nothing but a hand holds the warming\.$|^From 1 % power on they can go on automatic\.$/u, read => read('CORE.rodsAutomatic') !== 1 && read('CORE.wideRange') >= 1],
  [/^Neutron power is .+ %\.$/u, always], [/^It hardly changes\.$/u, read => Math.abs(read('CORE.startupRate')) < 0.01],
  [/^It (rises|falls) by ([\d.]+) powers of ten a minute\.$/u, (read, [, way, by]) => near(Number(by), Math.abs(read('CORE.startupRate')), 0.0051) && (way === 'rises') === read('CORE.startupRate') > 0],
  [/^Where it leaves the core, the lead is at (\d+) °C(?: and (warms|cools) by (\d+) °C an hour)?\.$/u, (read, [, at, way, by]) => near(Number(at), read('CORE.outletTemperature')) && near(Number(by ?? 0), Math.abs(read('CORE.outletChangePerHour'))) && (way === undefined || (way === 'warms') === read('CORE.outletChangePerHour') > 0)],
  // The figure is the coldest anywhere, and the place it names is that cold; between a steam generator and the pool nothing reads it.
  [/^Coldest lead (\d+) °C(?: (behind steam generator \d|in the cold pool|at the bottom of the pool|between a steam generator and the pool))?\.$/u, (read, [, at, place]) => {
    const coldestC = read('COLD.coldestLead'), named = coldPlaces.find(({ name }) => name === place)
    return near(Number(at), coldestC, 1.51) && (place === undefined || (named === undefined ? coldPlaces.every(({ path }) => read(path) > coldestC + 1) : near(read(named.path), coldestC, 1.01)))
  }],
  [/^The coldest lead is at (\d+) °C\.$/u, (read, [, at]) => near(Number(at), read('COLD.coldestLead'))],
  [/^The feedwater holds the lead until it leaves the core at 540 °C\.$/u, read => read('CORE.outletTemperature') < 540.1 && read('FP.feedAutomatic') === 1],
  [/^The feedwater is by hand, at (\d+) %\.$/u, (read, [, at]) => near(Number(at), read('FP.feedDemand')) && read('FP.feedAutomatic') !== 1], [/^It does not follow the lead\.$/u, read => read('FP.feedAutomatic') !== 1], [/^Then it follows the load asked for: ([\d.]+) MW\.$/u, (read, [, mw]) => near(Number(mw), read('TG.loadDemand'), 0.051)],
  [/^The turbine turns (\d+) times a minute\.$/u, (read, [, rpm]) => near(Number(rpm), read('TG.speed'))], [/^The generator gives ([\d.]+) MW\.$/u, (read, [, mw]) => near(Number(mw), read('TG.electricPower'), Number(mw) < 10 ? 0.051 : 0.51)],
  [/^The lead is hot, and the feedwater follows the load asked for: ([\d.]+) MW\.$/u, (read, [, mw]) => near(Number(mw), read('TG.loadDemand'), 0.51) && read('CORE.starting') !== 1 && read('FP.feedAutomatic') === 1], [/^That load is from the last reactor trip\.$|^This list stays here until a person asks for a load\.$/u, read => read('TG.loadSetByTrip') === 1],
  [/^Judged after a reactor trip\.$/u, read => read('CORE.shutDown') !== 1], [/^At power and in a start the reactor makes heat by design\.$/u, always],
  [/^Rods stopped, too fast\.$|^The neutrons rose faster than 0\.7 powers of ten a minute, so the regulating rods stopped where they are\.$/u, read => read('CORE.rodsStopped') === 1],
  [/^Core outlet warms too fast\.$|^In a start the lead that leaves the core may warm by about 30 °C an hour, and it warms by more than 60\.$/u, read => read('CORE.starting') === 1 && read('CORE.outletChangePerHour') > 60],
  [/^Draw them no further\.$|^Ask for 2 % less than they are withdrawn, and wait until they stand still\.$|^If the neutrons rise even then, the reactor is critical: go on with the step "Let the neutrons rise" of the procedure\.$|^In a start leave them open, and look why the lead gets cold\.$|^Put the regulating rods on automatic: they bring it back to that course by themselves\.$|^If that is refused, power is below 1 %: ask for 2 % less than they are withdrawn\.$/u, always],
  // The safety functions' own.
  [/^The hottest cladding is below 600 °C, and the lead leaves the core below 590 °C\.$/u, read => read('CORE.claddingTemperature') < 600 && read('CORE.outletTemperature') < 590], [/^Feedwater flows to the steam generators\.$/u, read => read('FWH.flow') > 0.1], [/^No feedwater flows\.$/u, read => read('FWH.flow') <= 0.1],
  [/^The coldest lead is more than 50 °C above freezing \(327 °C\)\.$/u, read => read('COLD.coldestLead') > 377.5],
  // The alarms that can stand while the lead is held after a trip.
  [/^Lead pump (\d) stopped\.$|^The motor of lead pump (\d) is off\.$/u, (read, [, one, other]) => !running(read).includes(Number(one ?? other) as never)], [/^Lead pumps stopped\.$|^Three or more of the eight are off, though their buses have power\.$/u, read => read('CORE.pumpsOff') >= 3],
  [/^The list in the box "The unit now" names them\.$|^Then start the pumps again, on their cards\.$/u, read => read('CORE.pumpsOff') >= 3], [/^At power two slow pumps trip the reactor by themselves within seconds: if it does not trip, press "Reactor trip"\.$/u, always],
  [/^If its bus has power and no tube beside it is broken, start it again, on its card\.$|^At power a second pump lost trips the reactor\.$/u, always],
  [/^Lead cold behind SG (\d)\.$|^Lead behind steam generator (\d) is below 380 °C, and it freezes at 327 °C\.$/u, (read, [, one, other]) => read(`SG${one ?? other}.leadOutletTemperature`) < 380], [/^Lead cold behind the SGs\.$|^Behind three or more steam generators lead is below 380 °C, and it freezes at 327 °C\.$/u, read => units.filter(unit => read(`SG${unit}.leadOutletTemperature`) < 380).length >= 3],
  [/^Lead cold in the cold pool\.$|^Lead in the cold pool is below 380 °C, and it freezes at 327 °C\.$/u, read => read('COLD.temperature') < 380], [/^Lead cold at the bottom of the pool\.$|^Lead at the bottom of the pool is below 380 °C, and it freezes at 327 °C\.$/u, read => read('COLD.bottomTemperature') < 380],
  [/^The alarm for the place names it\.$/u, read => units.some(unit => read(`SG${unit}.leadOutletTemperature`) < 380) || coldestTube(read) <= 335 || Math.min(read('COLD.temperature'), read('COLD.bottomTemperature')) < 380],
  [/^At power, start any lead pump that stands, put all of them by hand at full speed, and lower the load; trip the reactor if it goes on rising\.$/u, always],
  [/^One part of the core too hot\.$|^Its lead leaves more than 20 °C above the mean: something, most likely slag, keeps lead from it\.$/u, read => read('CORE.outletSpread') > 20], [/^At power, put the lead pumps by hand at full speed, on the card of any lead pump, and lower the load\.$|^Do not pull rods\.$|^If "Hottest over mean", in the detail of the reactor, goes on rising, all this only gains minutes: trip the reactor\.$|^A trip slows the pumps: after it, put those that run by hand at full speed again\.$|^Hydrogen, on the card Lead chemistry, clears slag in days\.$/u, always],
  [/^At power, take less feedwater: ask for less load\.$|^After a trip the procedure in the box "The unit now" says what to do\.$/u, always],
  [/^Feed (\d) held shut\.$|^The lead leaving steam generator (\d) went below 370 °C, so its feedwater is held shut until that lead is above 380 °C\.$/u, (read, [, one, other]) => read(`SG${one ?? other}.feedHeldShut`) === 1 && read(`SG${one ?? other}.feedFlow`) <= 0.1 && read(`SG${one ?? other}.leadOutletTemperature`) <= 380.1],
  [/^Feedwater held shut\.$|^The lead leaving three or more steam generators went below 370 °C, so the feedwater of each is held shut until its lead is above 380 °C\.$/u, read => units.filter(unit => read(`SG${unit}.feedHeldShut`) === 1 && read(`SG${unit}.feedFlow`) <= 0.1).length >= 3],
  [/^Lead near hot limit\.$|^With all settings as they are, lead outside the hot pool is reckoned to pass 480 °C in less than 8 hours, or has passed it\.$/u, read => read('COLD.hoursToHot') < 8 || read('COLD.hottestLead') > 480], [/^The button "Hot or frozen" shows when and why\.$/u, always],
  [/^Lead near cold limit\.$|^With all settings as they are, the coldest lead is reckoned to fall below 380 °C in less than 8 hours, or is below it\.$/u, read => read('COLD.hoursToCold') < 8 || read('COLD.coldestLead') < 380],
  [/^Heat opened dampers\.$|^The cold pool was above 480 °C for a minute, and a link there let the air dampers go: springs open them fully, whatever was asked for\.$/u, read => read('DMP.stuck') !== 1 && (read('DMP.positionDemand') === 100 || read('COLD.temperature') > 480)],
  [/^Above that temperature they open again each time, a minute after they are asked for less\.$|^Below it, a position set on their card holds\.$/u, always],
  [/^Lead heated with open dampers\.$|^The lead heaters are on, and the air dampers are more than 20 % open: the heaters work against the air cooling\.$/u, read => read('VESSEL.heaterPower') > 0 && read('DMP.position') > 20], [/^Set the dampers to 0 %, on their card\.$/u, read => !noPower(read)],
  [/^Air dampers stuck\.$|^They are not where they were asked to be\.$/u, read => read('DMP.stuck') === 1 || Math.abs(read('DMP.position') - read('DMP.positionDemand')) > 1], [/^Shut, they let the air take little heat from the vessel: after a trip only feedwater then cools the lead\.$/u, always],
  [/^Half the lead heaters lost\.$|^The rods on bus A get no current\.$/u, read => read('VESSEL.heatersLost') === 1], [/^At power nothing needs them\.$|^After a trip the other half can hold the lead for months, while bus B has power and the air dampers are shut\.$/u, always],
  [/^Grid lost\.$|^The grid gives no power and takes none, so the turbine is shut\.$|^The turbine trip cannot be reset until the grid is back\.$/u, read => read('GRID.energized') !== 1 && read('TG.electricPower') < 0.1], [/^The buses have power only while their diesels run\.$/u, read => (['A', 'B'] as const).every(bus => !live(read, bus) || read(`DG${bus}.speed`) > 0)],
  [/^Lead pumps ([\d, and]+) and sea pump ([AB]) get no power from it\.$/u, (read, [, some, bus]) => !live(read, bus as 'A' | 'B') && numbers(some!).every(unit => !running(read).includes(unit as never))], [/^The card of diesel [AB] shows whether its diesel runs\.$/u, always],
  [/^Diesel ([AB]) does not run\.$/u, (read, [, bus]) => read(`DG${bus}.speed`) === 0], [/^Bus ([AB]) is dead and its diesel stands\.$/u, (read, [, bus]) => !live(read, bus as 'A' | 'B') && read(`DG${bus}.speed`) === 0],
  [/^Press its start once\.$|^If it does not run then, its fault must be found at the machine\.$|^With both buses dead two days or more after a trip, the procedure "No power, hold the lead with the dampers" says what to do\.$/u, always],
  [/^Battery ([AB]) low\.$/u, (read, [, bus]) => read(`BAT${bus}.charge`) > 0 && read(`BAT${bus}.charge`) < 25 && !live(read, bus as 'A' | 'B')], [/^Less than an hour is left in it, and its bus has no power\.$/u, read => (['A', 'B'] as const).some(bus => read(`BAT${bus}.charge`) > 0 && read(`BAT${bus}.charge`) < 25 && !live(read, bus))],
  [/^When both batteries are empty, springs open the air dampers, unless they are stuck, and a person has to set them on the spot\.$/u, read => read('DMP.byHand') !== 1],
  [/^Battery ([AB]) empty\.$/u, (read, [, bus]) => read(`BAT${bus}.charge`) === 0 && !live(read, bus as 'A' | 'B')], [/^Nothing is left in it, and its bus has no power\.$/u, read => (['A', 'B'] as const).some(bus => read(`BAT${bus}.charge`) === 0 && !live(read, bus))], [/^A real control room would lose readings with it\.$/u, always],
  [/^Dampers only by hand\.$|^Both batteries are empty, and no motor moves the air dampers\.$/u, read => read('BATA.charge') === 0 && read('BATB.charge') === 0 && noPower(read)], [/^When that came, springs opened them once, unless they were stuck: their card shows where they stand\.$|^Ask for a position there, and a person on the spot winds them to it, in about 10 minutes for the full way\.$/u, always],
  [/^SG (\d) or (\d) tubes cold\.$/u, (read, [, one, other]) => Math.min(...[one, other].map(unit => read(`SG${unit}.coldestTubeTemperature`))) < valueOf('coldTubeAlarmC')], [/^SG (\d) or (\d): lead about to freeze\.$/u, (read, [, one, other]) => Math.min(...[one, other].map(unit => read(`SG${unit}.coldestTubeTemperature`))) < valueOf('coldTubeUrgentC')],
  [/^A tube in one of the two is below (\d+) °C, and lead freezes on it at 327 °C\.$/u, (read, [, limit]) => coldestTube(read) < Number(limit)], [/^While feedwater flows to the colder of the two, isolate it(?: now)?\.$/u, always],
  // Whether steam comes in, and whether the meter is off, is read from the instructor's orders, which no crew sees.
  [/^Moisture in the gas\.$/u, read => read('VESSEL.moisture') > 95], [/^Much moisture in the gas\.$/u, read => read('VESSEL.moisture') > 950],
  [/^A tube leaks, or the meter is off\.$/u, read => leaking(read) || read('VESSEL.moistureDrifts') === 1],
  [/^With more than 10 ppm of hydrogen (?:it is a tube|a tube leaks), unless hydrogen was sent through the lead in the last 10 hours \(the card Lead chemistry says how long ago that was\): the gas cleaning needs that long to burn it off\.$/u, read => read('VESSEL.hydrogen') <= 10 || leaking(read) || read('VESSEL.hydrogen') > read('VESSEL.moisture')],
  [/^With about 5 ppm of hydrogen the meter is off: have it changed, and isolate none\.$/u, read => read('VESSEL.hydrogen') > 6 || read('VESSEL.moistureDrifts') === 1],
  [/^If the moisture falls or stands still with a steam generator isolated, that one leaks: leave it isolated, and isolate no other\.$|^The moisture takes hours to fall, and this alarm stays as long\.$|^If the moisture still rises, isolate one steam generator after the other(?: now)?, for 3 minutes each\.$|^A healthy one takes about five minutes to come back\.$|^A leak that goes on trips the reactor, by the gas pressure, about half an hour after this alarm\.$/u, always],
  [/^Gas vent almost wide open\.$/u, read => read('VESSEL.argonVent') > 70], [/^If moisture and hydrogen are high too, it is steam from a tube, and at 130 kPa the reactor trips\.$/u, read => leaking(read) || read('VESSEL.moisture') < 100 || read('VESSEL.hydrogen') < 10],
  [/^If not, too much argon comes in: the vent just carries it off, and the bottles last about 11 hours\.$/u, read => leaking(read) || read('VESSEL.argonSupply') === 100 && read('VESSEL.coverGasPressure') < 113_000],
  [/^Gas pressure low\.$/u, read => read('VESSEL.coverGasPressure') < 1e6 * valueOf('coverGasLowMpa') + 1], [/^From 2 kPa below the pressure outside, at 99 kPa, the seals of the lid lift and air is drawn in, the faster the lower the gas stands: so the gas falls no further than about 10 kPa under the air outside\.$/u, read => read('VESSEL.coverGasPressure') > 101_300 - 11_000],
  [/^The nitrogen of that air shows in the gas, and its oxygen goes into the lead\.$|^Bring back the argon supply, or cool more slowly\.$/u, always],
  [/^Relief tank boils\.$|^Its water is at 100 °C and condenses no more steam\.$/u, read => read('RT.temperature') > 99], [/^Steam that still comes in blows off to the air, through the vent and filter of the tank\.$|^That takes pressure: the gas over the lead stands higher for it\.$|^Isolate the leaking steam generator now\.$|^If one of the alarms "SG 1 tube broken" to "SG 8 tube broken" stands, the plant has isolated that one by itself, and no more steam comes, unless its steam valve does not shut: an alarm of its own says that\.$|^Hot steam boils water away with it, and the level of the tank falls\.$/u, always],
  [/^Relief tank: water low\.$|^The tank stands below (\d+) %\.$/u, read => read('RT.level') < valueOf('reliefTankLowPercent')], [/^Gas blew out at the lid\.$/u, read => read('VESSEL.gasLostAtLid') > 0],
  [/^SG (\d) steam valve stuck\.$|^Steam generator (\d) was told to isolate, and its steam valve does not shut\.$/u, (read, [, one, other]) => read(`SG${one ?? other}.steamValveStuck`) === 1 && read(`SG${one ?? other}.isolate`) === 1 && read(`SG${one ?? other}.steamValvePosition`) > 0],
  [/^Sea pump ([AB]) stopped\.$/u, (read, [, pump]) => read(`SP.${pump!.toLowerCase()}Stands`) === 1], [/^With one pump the condenser gets warmer\.$|^With none it takes steam for less than a minute: then the turbine and, at power, the reactor trip\.$/u, always],
  [/^Turbine tripped\.$/u, read => read('TG.tripped') === 1], [/^Turbine at speed, breaker open\.$|^The turbine turns without load, and the bypass has the steam\.$|^The plant makes half its full load at most\.$/u, read => read('TG.speed') >= 3_000 && read('GCB.closed') !== 1 && read('TG.electricPower') < 0.1], [/^The generator breaker is by hand\.$|^Close it, or put it on automatic: the turbine then takes up load by 5 % a minute\.$/u, read => read('GCB.automatic') !== 1], [/^Steam can go to the condenser by the bypass while that holds its vacuum\.$|^If the reactor is on, it stays on, at no more than half power: find the cause and reset the trip\.$|^The turbine then runs up, in 10 minutes at most, goes on the grid at its full speed, and takes up load by 5 % a minute\.$|^Without steam it does not run up, and on the grid it trips by itself after half a minute without power\.$|^After a reactor trip the turbine stays off\.$/u, always],
]

export const sentences = (text: string): ReadonlyArray<string> => text.split(/(?<=[.!?])\s+(?=[A-Z"0-9])/u)
/** What is wrong with what the unit says now. */
export const wronglySaid = (unit: Unit, alarms?: 'reasons', list?: ReadonlyArray<Fact>): ReadonlyArray<string> => [...new Set(linesOf(unit, alarms, list).flatMap(({ where, text, besides }) => sentences(text).flatMap(sentence => {
  if (where !== 'alarm' && notAFact.test(sentence)) return [`${where}, not a fact: ${sentence}`]
  const known = claims.map(([words, check]) => ({ found: words.exec(sentence), check })).filter(({ found }) => found !== null)
  if (known.length === 0) return besides === true ? [] : [`${where}, not checked: ${sentence}`]
  return known.every(({ found, check }) => check(path => Number(unit.runtime.readVariable(path as VariablePath)), found!)) ? [] : [`${where}, not so: ${sentence}`]
})))]

/** A kept unit whose lead, vessel and core are all so many K warmer: hours of cooling or warming, without running them. */
export const warmer = (save: UnitSave, byK: number): UnitSave => {
  const shift = (value: unknown, key: string): unknown => Array.isArray(value) ? value.map(one => shift(one, key))
    : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, name === 'gas' || name === 'oxygen' ? one : shift(one, name)]))
    : typeof value === 'number' && key.endsWith('C') ? value + byK : value
  const next = structuredClone(save), { gas } = next.physics.primary
  // In those hours the vent let the gas out, or the supply brought more, so that the pressure stayed: fewer mol where it is warmer and the lead takes more of its room, 0.009 m³ for each kelvin.
  const stays = (gas.gasC + 273.15) / (gas.gasC + byK + 273.15) * (1 - 0.009 * byK / valueOf('coverGasM3'))
  const warmed = { ...gas, gasC: gas.gasC + byK, argonMol: gas.argonMol * stays, steamMol: gas.steamMol * stays, hydrogenMol: gas.hydrogenMol * stays, nitrogenMol: gas.nitrogenMol * stays }
  return { ...next, physics: { ...next.physics, primary: { ...shift(next.physics.primary, '') as UnitSave['physics']['primary'], gas: warmed } } }
}

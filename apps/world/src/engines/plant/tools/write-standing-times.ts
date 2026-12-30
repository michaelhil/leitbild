// Measures how long the alarms stand that the plant's own rule expects after a reactor trip, and writes standing-times.json, by which the engine says
// that one stands longer than it does in an ordinary trip.
//   bun apps/world/src/engines/plant/tools/write-standing-times.ts
// The plant says within which time such an alarm is to come, and not for how long it may stand. So its ordinary trips say it: each of RUNS is one unit
// that begins at full power, with nothing else wrong, and that nobody touches after the trip, for HOURS of its time. Of each alarm the longest that it stood
// at a stretch counts, in whichever run, as measured and without a margin. "stays": it still stood at the end of one, so that it stands is no news. One that
// is not named came in none of them.
import { join } from 'node:path'
import type { Data, Named } from '@leitbild/scenario'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { alarmRules } from '../alarms.ts'
import { alone, joined, mast, start, store } from '../test/definitions.ts'

const FILE = join(import.meta.dir, '../standing-times.json'), HOURS = 2, EVERY = 5, POWER = 5
const RUNS: readonly { readonly is: string; readonly component: string; readonly action: string }[] = [
  { is: 'the reactor is tripped by hand', component: '/unit/plant/manual-reactor-trip', action: 'press' },
  { is: 'the turbine is tripped by hand', component: '/unit/plant/manual-turbine-trip', action: 'press' },
  { is: 'one reactor coolant pump is stopped by hand', component: '/unit/plant/rcp-a', action: 'stop' },
]
type Stood = Named<number | 'stays'>
const expected = new Set(alarmRules(compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' }))).filter(rule => rule.effects.some(effect => effect.type !== 'writeSignal' && effect.annunciator?.expectedAfter !== undefined)).map(rule => String(rule.id)))

const run = async ({ is, component, action }: (typeof RUNS)[number]): Promise<Stood> => {
  const { definitions, clear } = await store(alone, joined, mast), { act, pass, look } = await start(definitions), stood: Record<string, number | 'stays'> = {}
  const told = async (): Promise<readonly (readonly [string, Named<Data>])[]> => (await Promise.all(['/unit/protection', '/unit/alarms'].map(async list => Object.entries((await look(list) as { seen: { contains?: Named<{ variables?: Named<Data> }> } }).seen.contains ?? {}))))
    .flat().filter(([name, { variables }]) => expected.has(name) && variables !== undefined && Number(variables.times) > 0).map(([name, { variables }]) => [name, variables!] as const)
  await pass(POWER)
  const did = await act(component, action) as { done: boolean; why?: string }
  if (!did.done) throw new Error(`${is}: ${did.why}`)
  for (let time = POWER; time < POWER + HOURS * 3600; time += EVERY) {
    await pass(EVERY)
    for (const [name, { standing, since, 'gone at': gone }] of await told()) { const seconds = (standing === true ? time + EVERY : Number(gone)) - Number(since); if (seconds > Number(stood[name] ?? 0)) stood[name] = Math.ceil(seconds) }
  }
  for (const [name, { standing }] of await told()) if (standing === true) stood[name] = 'stays'
  await clear()
  return stood
}

const [one] = process.argv.slice(2)
if (one !== undefined) { console.log(JSON.stringify(await run(RUNS[Number(one)]!))); process.exit(0) }
const each = await Promise.all(RUNS.map(async ({ is }, at) => {
  const child = Bun.spawn([process.execPath, import.meta.path, String(at)], { stdout: 'pipe', stderr: 'inherit' }), said = (await new Response(child.stdout).text()).trim().split('\n').at(-1) ?? ''
  if (await child.exited !== 0) throw new Error(`the run in which ${is} failed`)
  console.log(is, said)
  return JSON.parse(said) as Stood
}))
const stood = Object.fromEntries([...expected].sort().flatMap(name => { const its = each.flatMap(run => run[name] ?? []); return its.length === 0 ? [] : [[name, its.includes('stays') ? 'stays' : Math.max(...its.map(Number))]] }))
await Bun.write(FILE, `${JSON.stringify({ means: 'For how many seconds an alarm that is expected after a reactor trip stood at most in the ordinary trips under "runs", or that it stays. tools/write-standing-times.ts measures and writes it.', hours: HOURS, runs: RUNS.map(({ is }) => is), stood }, null, 2)}\n`)

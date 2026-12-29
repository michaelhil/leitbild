// The sound of the alarms: what is heard, what stops it and what does not, and that no two urgencies sound alike.
import { expect, test } from 'bun:test'
import type { Data, Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { PRIORITIES, type Priority } from '../at-a-glance.ts'
import { TONES, askingIn, hasAlarms, heardOf, samplesOf, chordOf, soundKept } from '../scenario/alarm-sound.ts'

const definitions = new Map<string, Definition>([['t/alarms', { form: 'definition/1', name: 't/alarms', means: 'Alarms.', visuals: { panel: { code: 'alarms', opens: 'once' } } }], ['t/alarm', { form: 'definition/1', name: 't/alarm', means: 'One.' }]])
type Raised = { readonly priority: Priority; readonly acknowledged?: boolean; readonly standing?: boolean; readonly times?: number; readonly since?: number }
const seen = (alarms: Readonly<Record<string, Raised>>, list = 't/alarms'): ReadonlyMap<string, Held> => new Map<string, Held>([['/unit/alarms', { name: '/unit/alarms', of: list, contains: Object.keys(alarms).map(name => `/unit/alarms/${name}`) }],
  ...Object.entries(alarms).map(([name, { priority, ...variables }]): [string, Held] => [`/unit/alarms/${name}`, { name: `/unit/alarms/${name}`, of: 't/alarm', contains: [], parameters: { priority }, variables: { acknowledged: false, standing: true, times: 1, since: 10, ...variables } as Record<string, Data> }])])
const heard = (alarms: Readonly<Record<string, Raised>>, silenced: ReadonlySet<string> = new Set()): Priority | undefined => heardOf(askingIn(seen(alarms), definitions), silenced)
const all = (alarms: Readonly<Record<string, Raised>>): ReadonlySet<string> => new Set(askingIn(seen(alarms), definitions).map(({ time }) => time))

test('the most pressing alarm that nobody acknowledged is heard, and none once all are', () => {
  expect(heard({ low: { priority: 'caution' }, dry: { priority: 'alarm' }, hot: { priority: 'warning' } })).toBe('alarm')
  expect(heard({ low: { priority: 'caution' }, dry: { priority: 'alarm', acknowledged: true } })).toBe('caution')
  expect(heard({ low: { priority: 'caution', acknowledged: true } })).toBeUndefined()
  // Its cause is gone and nobody has seen it: the list still asks, and so does the sound.
  expect(heard({ low: { priority: 'caution', standing: false } })).toBe('caution')
})

test('silence stops what asks now and no more: a new alarm sounds, and one that is raised again', () => {
  const before = { dry: { priority: 'alarm' }, low: { priority: 'caution' } } as const, silenced = all(before)
  expect(heard(before, silenced)).toBeUndefined()
  // They ask as before: nothing of the session was changed.
  expect(askingIn(seen(before), definitions)).toHaveLength(2)
  expect(heard({ ...before, slow: { priority: 'notice' } }, silenced)).toBe('notice')
  expect(heard({ ...before, low: { priority: 'caution', times: 2, since: 50 } }, silenced)).toBe('caution')
})

test('only who has a list of alarms hears them', () => {
  expect(hasAlarms(seen({}), definitions)).toBe(true)
  const without = seen({ dry: { priority: 'alarm' } }, 't/other')
  expect([hasAlarms(without, definitions), askingIn(without, definitions)]).toEqual([false, []])
})

test('each urgency has a tone of its own: the more it presses the higher, with more pulses and sooner again; none is twice another', () => {
  const tones = PRIORITIES.map(one => TONES[one])
  for (const [i, tone] of tones.entries()) {
    expect(tone.pulses * tone.every).toBeLessThan(tone.again)
    const next = tones[i + 1]
    if (next !== undefined) expect([next.hertz > tone.hertz * 1.15, next.pulses > tone.pulses, next.again < tone.again]).toEqual([true, true, true])
    for (const other of tones) expect(Math.abs(other.hertz / tone.hertz - 2)).toBeGreaterThan(0.02)
  }
})

test('a round begins and ends in quiet, has no jump in it, and none is louder than another by much', () => {
  const rate = 48_000, loud = PRIORITIES.map(one => {
    const samples = samplesOf(TONES[one], rate)
    expect(samples).toHaveLength(TONES[one].again * rate)
    expect([samples[0], samples.at(-1)]).toEqual([0, 0])
    let most = 0, jump = 0
    for (let i = 1; i < samples.length; i += 1) { most = Math.max(most, Math.abs(samples[i]!)); jump = Math.max(jump, Math.abs(samples[i]! - samples[i - 1]!)) }
    expect(jump).toBeLessThan(0.1)
    return most
  })
  expect(Math.max(...loud)).toBeLessThanOrEqual(0.25)
  expect(Math.min(...loud) / Math.max(...loud)).toBeGreaterThan(0.9)
})

test('a browser remembers that it was switched off; one that keeps nothing has it on, without a fault', () => {
  const kept = new Map<string, string>(), sound = soundKept(() => ({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) }))
  expect(sound.isOn()).toBe(true)
  sound.keep(false); expect(sound.isOn()).toBe(false)
  sound.keep(true); expect(sound.isOn()).toBe(true)
  const none = soundKept(() => { throw new Error('refused') })
  none.keep(false); expect(none.isOn()).toBe(true)
})

test('the notes of a horn are heard together, once, no louder than an alarm, and begin and end in quiet', () => {
  const rate = 48_000, samples = chordOf([370, 660], 1.4, rate)
  expect(samples).toHaveLength(1.4 * rate); expect(samples[0]).toBe(0); expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001)
  expect(samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0)).toBeWithin(0.05, 0.2501)
})

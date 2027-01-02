// The levers of what is in hand on a page: folded, their buttons are gone and their keys go on, and what waits for a hand now stays there. A button whose key was
// given to something else stays too: a thing that can be done does not vanish with its key.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { type InHand, worksOf } from '@leitbild/view'
import { pageOf } from './mounted.ts'

const means = 'm', both = { means, limits: [-1, 1], 'springs to': 0 } as const
const hand: InHand = { ofs: ['a/train'], works: worksOf('/train', { drive: { means, with: { go: { ...both, lever: 'go', says: ['Slow down', 'Speed up'] } } }, awake: { means, label: 'Press awake', lever: 'own 1' }, 'open the doors': { means, label: 'Open the doors' } }, undefined, '/train', true) }
const key = (type: string, code: string): boolean => globalThis.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }))
test('folded, the keys go on and what is asked now stays there; a key that is given away leaves the button', async () => {
  const kept = new Map<string, string>([['keys', JSON.stringify([{ label: 'My keys', for: ['a/train'], called: {}, works: { 'key w': ['do awake'], 'key o': ['do open the doors'] } }])]]), was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, is: string) => { kept.set(name, is) }, removeItem: (name: string) => { kept.delete(name) } } })
  const page = await pageOf(join(import.meta.dir, '../Levers.svelte')), did: string[] = []
  try {
    Object.assign(document, { hasFocus: () => true, querySelector: () => null })
    const hold = (_: string, action: string, sent: unknown) => { did.push(`holds ${action} ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => void did.push('lets go') } }
    const one = page.mounted({ hand, hold, request: (_: string, action: string) => void did.push(action), asked: [], about: 'Hold a button.' })
    expect(one.text()).toBe('Fold Set up controls Your keys work this Speed upSlow down SPress awake WOpen the doors OHold a button.')
    one.does('click', 'Fold'); await Promise.resolve(); one.change({ asked: [] })
    expect([one.text(), kept.has('levers folded')]).toEqual(['Levers Set up controls Your keys work this', true])
    key('keydown', 'KeyS'), key('keyup', 'KeyS'), key('keydown', 'KeyW'), key('keyup', 'KeyW'), key('keydown', 'KeyO'), key('keyup', 'KeyO')
    expect(did).toEqual(['holds drive {"go":-1}', 'lets go', 'awake', 'open the doors'])
    one.change({ asked: ['own 1'] }); expect(one.text()).toBe('Levers Set up controls Your keys work this Press awake W')
    one.does('click', 'Levers'); one.change({ asked: [] }); expect([one.text().startsWith('Fold'), kept.has('levers folded')]).toEqual([true, false])
    one.close()
  } finally { await page.end(); if (was === undefined) delete (globalThis as { localStorage?: unknown }).localStorage; else Object.defineProperty(globalThis, 'localStorage', was) }
})
test('a list is there for whoever opens it: joined, the buttons are gone and its keys work the same levers; closed, they are back', async () => {
  const loader: InHand = { ofs: ['machine/wheel-loader'], works: worksOf('/loader', { drive: { means, with: { lift: { ...both, lever: 'lift', says: ['Lower it', 'Raise it'] } } } }) }, lists = [{ label: 'Before it drives off', lines: ['Belt on', 'Bucket and steering tried over their whole way'] }]
  const page = await pageOf(join(import.meta.dir, '../Levers.svelte')), did: string[] = []
  try {
    Object.assign(document, { hasFocus: () => true, querySelector: () => null })
    const hold = (_: string, action: string, sent: unknown) => { did.push(`holds ${action} ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => void did.push('lets go') } }
    const one = page.mounted({ hand: loader, lists, hold, request: () => undefined })
    expect([one.text().includes('Checklist'), one.text().includes('Belt on'), one.text().includes('Raise it')]).toEqual([true, false, true])
    one.does('click', 'Checklist'); await Promise.resolve(); one.change({ lists: structuredClone(lists) })
    expect([one.text().includes('Belt on'), one.text().includes('0 of 2 done'), one.text().includes('Raise it')]).toEqual([true, true, false])
    key('keydown', 'KeyI'), key('keyup', 'KeyI'); expect(did).toEqual(['holds drive {"lift":1}', 'lets go'])
    one.does('click', 'Checklist'); await Promise.resolve(); one.change({}); expect(one.text()).toContain('Raise it')
    one.close()
  } finally { await page.end() }
})

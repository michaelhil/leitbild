// One's own keys as a browser keeps them: two panels and two windows that change them, and what a later edition of the page wrote.
import { expect, test } from 'bun:test'
import { type Keys, deviceNames, ownKeys } from '../src/index.ts'
import { MadePage } from './page-made.ts'

const keys = (kind: string | undefined, works: Keys['works']): Keys => ({ label: 'My keys', ...(kind === undefined ? {} : { for: [kind] }), works, called: {} })
const puts = (one: Keys) => (own: readonly Keys[]): readonly Keys[] => [one, ...own.filter(each => each.for?.[0] !== one.for?.[0])]
test('two panels do not write over each other, and each change is taken back alone', () => {
  const page = new MadePage(), one = ownKeys(page.window), other = ownKeys(page.window), loader = keys('a/loader', { 'key p': ['do dig'] }), ferry = keys('a/ferry', { 'key 1': ['do sail'] })
  let told = 0; const stop = other.heard(() => { told += 1 })
  one.read(), other.read()
  const back = one.change(puts(loader)); other.change(puts(ferry))
  expect([one.read(), told]).toEqual([[ferry, loader], 2])
  back(); expect(one.read()).toEqual([ferry])
  const all = one.change(() => []); expect(page.kept.has('keys')).toBe(false); all(); expect(other.read()).toEqual([ferry])
  // Another window says it with an event; nothing is heard any more after the end.
  const before = told; page.dispatchEvent(Object.assign(new Event('storage'), { key: 'keys' })), page.dispatchEvent(Object.assign(new Event('storage'), { key: 'else' })); expect(told).toBe(before + 1)
  stop(); one.change(() => []); expect(told).toBe(before + 1)
})
test('what this page cannot read is left alone and kept', () => {
  const page = new MadePage(), own = ownKeys(page.window), later = { label: 'Later', works: 'otherwise' }, odd = { label: 'My keys', for: ['a/loader'], called: {}, works: { 'key t': [{ later: 1 }] } }
  page.kept.set('keys', JSON.stringify([later, odd])); expect(own.read() as readonly unknown[]).toEqual([odd])
  own.change(puts(keys('a/ferry', { 'key 1': ['do sail'] }))); expect(JSON.parse(page.kept.get('keys')!)).toEqual([keys('a/ferry', { 'key 1': ['do sail'] }), odd, later])
})
test('where a browser keeps nothing they hold in this page', () => {
  const page = new MadePage(), warn = console.warn; console.warn = () => undefined
  try {
    Object.assign(page.localStorage, { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } })
    const own = ownKeys(page.window), loader = keys('a/loader', { 'key p': ['do dig'] }); own.change(() => [loader]); expect(own.read()).toEqual([loader])
  } finally { console.warn = warn }
})
test('a device has the name it is given, and its own again when that is taken away', () => {
  const names = deviceNames(new MadePage().window); names.write('1234:abcd', ' Panel '), names.write('1:2', 'x'); expect(names.read()).toEqual({ '1234:abcd': 'Panel', '1:2': 'x' }); names.write('1:2', ''); expect(names.read()).toEqual({ '1234:abcd': 'Panel' })
})

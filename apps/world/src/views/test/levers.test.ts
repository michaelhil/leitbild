// The word for a lever in every definition of World: it is one of the list, a key and a stick reach it, everything that is driven can be stopped with the one stop key,
// and no plant is worked by keys.
import { expect, test } from 'bun:test'
import { join, sep } from 'node:path'
import { type Definition, type Named, type Spec, definitionOver } from '@leitbild/scenario'
import { CONTROLLER, KEYBOARD, LEVERS, OF_VIEWS, REAL_LEVERS, SHIPPED, type Work, helpOf, reachOf, worksOf } from '@leitbild/view'

const SRC = join(import.meta.dir, '../..'), all = new Map<string, { readonly file: string; readonly said: Definition }>()
for (const folder of ['engines/*/definitions', 'scenarios/definitions', 'scenarios/shared/definitions', 'scenarios/own/definitions', 'views/*/definitions']) for (const file of new Bun.Glob(`${folder}/**/*.json`).scanSync({ cwd: SRC })) {
  const said = await Bun.file(join(SRC, file)).json() as Definition
  if (said.form === 'definition/1') all.set(said.name, { file: file.replaceAll(sep, '/'), said })
}
const whole = (name: string): Definition | undefined => { const own = all.get(name.replace(/#.*/, ''))?.said, base = own?.of === undefined ? undefined : whole(own.of); return own === undefined || base === undefined ? own : definitionOver(base, own) }
const ofsOf = (name: string): readonly string[] => { const own = all.get(name)?.said; return own === undefined ? [] : [name, ...(own.of === undefined ? [] : ofsOf(own.of.replace(/#.*/, '')))] }
const wordsIn = ({ actions = {} }: Pick<Definition, 'actions'>): readonly string[] => Object.values(actions).flatMap(({ lever, with: sent = {} }) => [lever, ...Object.values(sent as Named<Spec>).flatMap(one => (typeof one.lever === 'object' ? Object.values(one.lever) : one.lever))]).filter(word => word !== undefined)
const withLevers = [...all.keys()].map(name => ({ name, file: all.get(name)!.file, works: worksOf('/it', whole(name)!.actions), words: wordsIn(whole(name)!) })).filter(({ words }) => words.length > 0)

test('every word for a lever is in the list and has as many ends as the list says, and none is said twice', () => {
  expect(withLevers.length).toBeGreaterThan(20)
  for (const { name, works, words } of withLevers) {
    expect({ name, unknown: words.filter(word => !LEVERS.has(word)), twice: words.filter((word, at) => words.indexOf(word) !== at) }).toEqual({ name, unknown: [], twice: [] })
    const isOtherwise = ({ lever, held, ends, rest }: Work): boolean => held && ends !== undefined && LEVERS.get(lever) !== (ends[0] === rest ? 1 : 2)
    expect({ name, otherwise: works.filter(isOtherwise).map(({ lever }) => lever) }).toEqual({ name, otherwise: [] })
  }
})
test('a key and a stick reach every lever of every machine, but the real levers, which have a key set of their own', () => {
  const real = new Set(Object.values(REAL_LEVERS.works).flat().map(word => word.replace(/^-/, '')))
  for (const { name, works } of withLevers) for (const device of [KEYBOARD, CONTROLLER]) {
    const none = helpOf({ works, ofs: ofsOf(name) }, device, SHIPPED).filter(({ lever, controls }) => controls.length === 0 && !real.has(lever)).map(({ does }) => does)
    expect({ name, device: device.label, none }).toEqual({ name, device: device.label, none: [] })
    // The set for the real levers reaches them.
    for (const { lever, controls } of helpOf({ works, ofs: ofsOf(name) }, device, [REAL_LEVERS, ...SHIPPED])) if (real.has(lever)) expect({ name, lever, has: controls.length > 0 }).toEqual({ name, lever, has: true })
  }
})
test('what an engine drives stops with the stop key, and no plant names a lever', () => {
  // The flying ones and the ships of the design site are moved by no engine here yet.
  for (const { name, file, works } of withLevers) if (file.startsWith('engines/') && works.some(({ lever }) => lever === 'go')) expect({ name, stops: reachOf('space', { works, ofs: ofsOf(name) }, SHIPPED)?.work.lever }).toEqual({ name, stops: 'brake' })
  expect(withLevers.filter(({ file }) => /^engines\/(plant|lead-plant|procedure|grid)\//.test(file)).map(({ name }) => name)).toEqual([])
  for (const word of OF_VIEWS) expect(LEVERS.has(word)).toBe(true)
})

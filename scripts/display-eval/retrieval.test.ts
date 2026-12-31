import { describe, expect, test } from 'bun:test'
import { weatherQuantities } from '../../apps/world/src/engines/weather/laws/quantities.ts'
import { fixtureScene } from './cases.ts'
import { hits, keyerHit, loadPairs, PLUGINS, scoreRecall, signalCatalog, stalePairs, type RetrievalPair, type SearchMatch } from './retrieval.ts'

const match = (fields: Partial<SearchMatch> & Pick<SearchMatch, 'kind' | 'objectId'>): SearchMatch => ({ label: 'x', plugin: 'p', score: 1, ...fields })

describe('T11 hit rules (architecture A4 matches)', () => {
  test('an observable by its ref or by objectId + tag, as the pair declares (R23); never the same signal on another unit', () => {
    const ref = { kind: 'ref', ref: 'halden-2#sgB.levelPercent' } as const
    const tag = { kind: 'tag', objectId: 'halden-2', tag: 'SG-B-LVL-NR' } as const
    const unit2 = match({ kind: 'observable', objectId: 'halden-2', ref: 'halden-2#sgB.levelPercent', tag: 'SG-B-LVL-NR' })
    expect([hits(ref, unit2), hits(tag, unit2)]).toEqual([true, true])
    const unit3 = match({ kind: 'observable', objectId: 'halden-3', ref: 'halden-3#sgB.levelPercent', tag: 'SG-B-LVL-NR' })
    expect([hits(ref, unit3), hits(tag, unit3)]).toEqual([false, false])
    // A tag is never a ref.
    expect(hits({ kind: 'ref', ref: 'halden-2#SG-B-LVL-NR' }, unit2)).toBe(false)
    expect(hits(tag, match({ kind: 'object', objectId: 'halden-2' }))).toBe(false)
  })

  test('a grid element by its asset id, or an observable measured on it; a grid quantity by its ref', () => {
    const element = { kind: 'element', objectId: 'grid-g', element: 'branch:b' } as const
    expect(hits(element, match({ kind: 'element', objectId: 'grid-g', element: { id: 'branch:b', class: 'switch' } }))).toBe(true)
    expect(hits(element, match({ kind: 'observable', objectId: 'grid-g', ref: 'grid-g#branch:b.loading', element: { id: 'branch:b', class: 'switch' } }))).toBe(true)
    expect(hits(element, match({ kind: 'element', objectId: 'grid-g', element: { id: 'branch:c', class: 'switch' } }))).toBe(false)
    const loading = { kind: 'ref', ref: 'grid-g#branch:b.loading' } as const
    expect(hits(loading, match({ kind: 'element', objectId: 'grid-g', element: { id: 'branch:b', class: 'switch' } }))).toBe(false)
    expect(hits(loading, match({ kind: 'observable', objectId: 'grid-g', ref: 'grid-g#branch:b.loading' }))).toBe(true)
    expect(hits({ kind: 'object', objectId: 'unit-1' }, match({ kind: 'object', objectId: 'unit-1' }))).toBe(true)
  })

  test('reviewed recall leaves removed pairs out and scores re-keyed ones by their new expectations; raw scores every pair as mined', () => {
    const base = { plugin: 'weather', form: 'id', source: 's', review: 'AI-drafted, pending review' } as const
    const pairs: ReadonlyArray<RetrievalPair> = [
      { ...base, query: { text: 'a' }, expect: [{ kind: 'object', objectId: 'weather-a' }], removed: 'names a condition' },
      { ...base, query: { text: 'b' }, expect: [{ kind: 'object', objectId: 'weather-b' }], rekeyed: { reason: 'names b', was: [{ kind: 'object', objectId: 'weather-x' }] } },
    ]
    const scored = scoreRecall(pairs, [{ matches: [match({ kind: 'object', objectId: 'weather-a' })] }, { matches: [match({ kind: 'object', objectId: 'weather-b' })] }])
    expect([scored.all, scored.raw.all]).toEqual([{ pairs: 1, hits: 1, recall: 1 }, { pairs: 2, hits: 1, recall: 0.5 }])
  })

  test('recall counts a hit within the top 8 only, per plugin and overall, and lists every miss', () => {
    const pair = (plugin: string, objectId: string): RetrievalPair => ({ plugin, query: { text: objectId }, expect: [{ kind: 'object', objectId }], form: 'id', source: 's', review: 'AI-drafted, pending review' })
    const filler = Array.from({ length: 8 }, (_, index) => match({ kind: 'object', objectId: `other:${index}` }))
    const scored = scoreRecall([pair('weather', 'weather-a'), pair('weather', 'weather-b')], [
      { matches: [match({ kind: 'object', objectId: 'weather-a' })] },
      { matches: [...filler, match({ kind: 'object', objectId: 'weather-b' })] },
    ])
    expect(scored.byPlugin.weather).toEqual({ pairs: 2, hits: 1, recall: 0.5 })
    expect(scored.misses).toHaveLength(1)
    expect(scored.pass).toBe(false)
  })
})

describe('T11 with the keyer\'s sets (R37b)', () => {
  test('an accept entry is a ref, an object, or an element answered by any signal of it on the pair\'s unit', () => {
    const element = match({ kind: 'observable', objectId: 'halden-2', ref: 'halden-2#sgB.levelPercent', element: { id: 'sgB', class: 'store' } })
    expect([keyerHit(['halden-2#sgB.levelPercent'], 'halden-2', element), keyerHit(['sgB'], 'halden-2', element), keyerHit(['sgB'], 'halden-3', element), keyerHit(['halden-2'], 'halden-2', element)]).toEqual([true, true, false, false])
    expect(keyerHit(['halden-2'], 'halden-2', match({ kind: 'object', objectId: 'halden-2' }))).toBe(true)
  })
})

describe('the T11 corpus', () => {
  test('the reviewed set (R34) keeps at least 150 pairs and at least 20 for every plugin, each with an expectation', async () => {
    const all = await loadPairs()
    // Removed pairs give their reason; re-keyed ones keep the mined expectations that raw recall scores.
    for (const pair of all) if (pair.removed !== undefined) expect(pair.removed.length).toBeGreaterThan(10)
    for (const pair of all) if (pair.rekeyed !== undefined) expect([pair.rekeyed.reason.length > 10, pair.rekeyed.was.length > 0]).toEqual([true, true])
    const pairs = all.filter(pair => pair.removed === undefined)
    expect(pairs.length).toBeGreaterThanOrEqual(150)
    for (const plugin of PLUGINS) expect({ plugin, enough: pairs.filter(pair => pair.plugin === plugin).length >= 20 }).toEqual({ plugin, enough: true })
    for (const pair of pairs) expect(pair.expect.length).toBeGreaterThan(0)
    // Norwegian names and qualified objectId# forms are in it (V14).
    expect(pairs.filter(pair => /[æøåÆØÅ]/.test(pair.query.text)).length).toBeGreaterThanOrEqual(10)
    expect(pairs.filter(pair => pair.form === 'qualified').length).toBeGreaterThanOrEqual(8)
  })

  test('every plant ref names a variable path and every tag an I&C tag, every weather ref a quantity id, and every object is one of the fixture\'s or one its cues create by 240 s', async () => {
    const fixture = (await fixtureScene('fixture:integrated-all-plugins'))!
    // The Fieldwork cues create Truck 2 (120 s), R-2 Shelter (150 s) and U-2 Pumping station fuel (180 s) with these ids;
    // retrieval.ts checks them, and the grid elements, in the scene it asks.
    const objects = new Set([...Object.keys(fixture.arranged.parts), 'unit-1', 'task-1', 'task-2'])
    const plugins: Record<string, string> = { pwr: 'process-plant', 'halden-four-unit-grid': 'electric-grid', 'weather-area': 'weather', 'weather-probe': 'weather' }
    const catalog = signalCatalog(id => plugins[fixture.arranged.parts[id]?.is ?? ''], weatherQuantities.map(quantity => quantity.id))
    expect(stalePairs(await loadPairs(), { objects, ...catalog, elementExists: () => true })).toEqual([])
    // A plant ref names a variable path, never a tag (R23).
    expect([catalog.signalExists('halden-2', 'pressurizer.pressureMPa'), catalog.signalExists('halden-2', 'PT-455'), catalog.tagExists('halden-2', 'PT-455')]).toEqual([true, false, true])
  })
})

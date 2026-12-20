/** T11 (plan v3.1 Appendix F): retrieval recall@8 of
 * world.scene.observables.search (architecture A4) on at least 150
 * pairs, at least 20 per plugin, every plugin of the integrated fixture. A pair is
 * a person's or agent's words and what they mean, matched as the pair
 * declares (lead ruling R23): an observable by its ref `objectId#signalId`
 * (signalId as the plugin declares it: the plant's variable path, the grid's
 * `<assetId>.<quantity>` or `grid.<name>`, the weather's quantity id), by
 * objectId + its I&C tag, a grid element by its asset id (or an observable
 * measured on it), or an object. Pairs live in
 * apps/world/tests/fixtures/retrieval/.
 *
 *   LEITBILD_PROBE_ORIGIN=http://127.0.0.1:<port> bun scripts/display-eval/retrieval.ts <absolute-output-dir> [--seconds=240] [--keys=<keyer sets>]
 *
 * scenes on a loopback local stack only: saves the integrated fixture in its own
 * Workspace, plays it `--seconds` at maximum pace (the Fieldwork cues create
 * Truck 2 and tasks R-2 and U-2 by then), checks every pair's expected
 * identity exists in that scene, then asks the search in batches of 8 queries. */
import { mkdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { referencePlantCatalog } from './plant-catalog.ts'
import { givenSceneOf } from '../../apps/world/src/core/scenes/stored.ts'
import { fixtureScene } from './cases.ts'

/** One search query as A4 takes it. */
export interface SearchQuery { readonly text: string; readonly plugin?: string; readonly category?: string; readonly objectId?: string }

/** What a pair means; any one expectation among the top 8 matches is a hit. */
export type Expected =
  | { readonly kind: 'object'; readonly objectId: string }
  /** An observable by its ref, `objectId#signalId`. */
  | { readonly kind: 'ref'; readonly ref: string }
  /** An observable of this object carrying this I&C tag. */
  | { readonly kind: 'tag'; readonly objectId: string; readonly tag: string }
  /** A grid element by its asset id, or an observable measured on it. */
  | { readonly kind: 'element'; readonly objectId: string; readonly element: string }

export interface RetrievalPair {
  readonly plugin: string
  readonly query: SearchQuery
  readonly expect: ReadonlyArray<Expected>
  /** How the words name it: a label, part of one, a folded or Norwegian spelling, a qualified or id form, a category word, or mined words. */
  readonly form: 'label' | 'partial' | 'folded' | 'norwegian' | 'qualified' | 'id' | 'category' | 'quantity' | 'procedure-phrase' | 'agent-search'
  readonly source: string
  readonly review: 'AI-mined, pending review' | 'AI-drafted, pending review'
  /** Lead ruling R34's review, from the query text alone: out of the gate set, with the reason. */
  readonly removed?: string
  /** R34: the expectations the query names replace the mined ones, which raw recall still scores. */
  readonly rekeyed?: { readonly reason: string; readonly was: ReadonlyArray<Expected> }
}

/** One match as A4 returns it. */
export interface SearchMatch {
  readonly kind: 'observable' | 'element' | 'object'
  readonly ref?: string
  readonly objectId: string
  readonly label: string
  readonly plugin: string
  readonly element?: { readonly id: string; readonly class: string }
  readonly tag?: string
  readonly quantity?: string
  readonly score: number
}
export interface SearchResult { readonly matches: ReadonlyArray<SearchMatch>; readonly refused?: { readonly code: string; readonly message: string } }

export const PLUGINS = ['process-plant', 'electric-grid', 'weather', 'fieldwork'] as const
export const pairFile = (plugin: string): string => new URL(`../../apps/world/tests/fixtures/retrieval/${plugin}-pairs.json`, import.meta.url).pathname
export const loadPairs = async (): Promise<ReadonlyArray<RetrievalPair>> =>
  (await Promise.all(PLUGINS.map(async plugin => (await Bun.file(pairFile(plugin)).json() as { pairs: ReadonlyArray<RetrievalPair> }).pairs))).flat()

export const hits = (expected: Expected, match: SearchMatch): boolean => {
  if (expected.kind === 'ref') return match.kind === 'observable' && match.ref === expected.ref
  if (match.objectId !== expected.objectId) return false
  if (expected.kind === 'object') return match.kind === 'object'
  if (expected.kind === 'tag') return match.kind === 'observable' && match.tag === expected.tag
  return match.kind !== 'object' && match.element?.id === expected.element
}

/**
 * Recall@8 per plugin and over the reviewed pairs (R34: the gate set, without removed pairs, with re-keyed expectations),
 * with every miss and what came back instead; raw recall scores every pair with its original expectations.
 */
export const scoreRecall = (pairs: ReadonlyArray<RetrievalPair>, results: ReadonlyArray<SearchResult>) => {
  const rankOf = (expect: ReadonlyArray<Expected>, result: SearchResult) => {
    const at = result.matches.slice(0, 8).findIndex(match => expect.some(expected => hits(expected, match)))
    return at < 0 ? null : at + 1
  }
  const raw = pairs.map((pair, index) => ({ pair, rank: rankOf(pair.rekeyed?.was ?? pair.expect, results[index]!), result: results[index]! }))
  const rows = pairs.flatMap((pair, index) => pair.removed === undefined ? [{ pair, rank: rankOf(pair.expect, results[index]!), result: results[index]! }] : [])
  const tally = (subset: typeof rows) => ({ pairs: subset.length, hits: subset.filter(row => row.rank !== null).length, recall: subset.length === 0 ? null : subset.filter(row => row.rank !== null).length / subset.length })
  const byPlugin = Object.fromEntries(PLUGINS.map(plugin => [plugin, tally(rows.filter(row => row.pair.plugin === plugin))]))
  const all = tally(rows)
  return {
    all,
    byPlugin,
    raw: { all: tally(raw), byPlugin: Object.fromEntries(PLUGINS.map(plugin => [plugin, tally(raw.filter(row => row.pair.plugin === plugin))])) },
    // T11: recall@8 ≥ 0.95 on ≥ 150 pairs, ≥ 20 per plugin.
    pass: all.pairs >= 150 && (all.recall ?? 0) >= 0.95 && PLUGINS.every(plugin => byPlugin[plugin]!.pairs >= 20),
    misses: rows.filter(row => row.rank === null).map(({ pair, result }) => ({
      plugin: pair.plugin, query: pair.query, form: pair.form,
      ...(result.refused === undefined ? {} : { refused: result.refused.code }),
      got: result.matches.slice(0, 3).map(match => `${match.kind} ${match.ref ?? match.element?.id ?? match.objectId} "${match.label}"`),
    })),
  }
}

/**
 * Lead ruling R37(b): an independent keyer's acceptable-target sets for the plant pairs, by index in the plant pair
 * file. An entry with '#' is a ref; halden-N the object; any other id an element, answered by any of its
 * signals on the pair's unit.
 */
export type KeyerSets = Readonly<Record<string, { readonly accept: ReadonlyArray<string> }>>

const unitOf = (pair: RetrievalPair): string => {
  const first = (pair.rekeyed?.was ?? pair.expect)[0]!
  return first.kind === 'ref' ? first.ref.split('#')[0]! : first.objectId
}
export const keyerHit = (accept: ReadonlyArray<string>, unit: string, match: SearchMatch): boolean => accept.some(entry => entry.includes('#')
  ? match.ref === entry
  : /^halden-\d+$/.test(entry) ? match.kind === 'object' && match.objectId === entry : match.objectId === unit && match.element?.id === entry)

/** Reviewed recall with the keyer's sets standing in for the plant pairs' own expectations (other plugins unchanged). */
export const scoreWithKeyer = (pairs: ReadonlyArray<RetrievalPair>, results: ReadonlyArray<SearchResult>, keys: KeyerSets) => {
  let plantIndex = -1
  const rows = pairs.flatMap((pair, index) => {
    if (pair.plugin === 'process-plant') plantIndex += 1
    if (pair.removed !== undefined) return []
    const top = results[index]!.matches.slice(0, 8)
    const keyed = pair.plugin === 'process-plant' ? keys[String(plantIndex)] : undefined
    if (pair.plugin === 'process-plant' && keyed === undefined) throw new Error(`no keyer set for plant pair ${plantIndex} "${pair.query.text}"`)
    const hit = keyed === undefined ? top.some(match => pair.expect.some(expected => hits(expected, match))) : top.some(match => keyerHit(keyed.accept, unitOf(pair), match))
    return [{ plugin: pair.plugin, query: pair.query.text, hit }]
  })
  const tally = (subset: typeof rows) => ({ pairs: subset.length, hits: subset.filter(row => row.hit).length, recall: subset.length === 0 ? null : subset.filter(row => row.hit).length / subset.length })
  const all = tally(rows)
  return { all, byPlugin: Object.fromEntries(PLUGINS.map(plugin => [plugin, tally(rows.filter(row => row.plugin === plugin))])), pass: (all.recall ?? 0) >= 0.95, misses: rows.filter(row => !row.hit).map(row => `${row.plugin}: ${row.query}`) }
}

/** What exists in the scene the pairs are asked in, to find stale pairs before scoring. */
export interface Known {
  readonly objects: ReadonlySet<string>
  readonly elementExists: (objectId: string, element: string) => boolean
  readonly signalExists: (objectId: string, signalId: string) => boolean
  readonly tagExists: (objectId: string, tag: string) => boolean
}

/** The object a pair's expectation is about (a ref's part before '#'). */
const subjectOf = (expected: Expected): string => expected.kind === 'ref' ? expected.ref.split('#')[0]! : expected.objectId

/** The expectations no scene object, element or signal answers: a corpus defect, fixed before any score. */
export const stalePairs = (pairs: ReadonlyArray<RetrievalPair>, known: Known) => pairs.flatMap(pair => {
  const stale = pair.expect.filter(expected => !known.objects.has(subjectOf(expected))
    || (expected.kind === 'ref' && !known.signalExists(subjectOf(expected), expected.ref.slice(expected.ref.indexOf('#') + 1)))
    || (expected.kind === 'tag' && !known.tagExists(expected.objectId, expected.tag))
    || (expected.kind === 'element' && !known.elementExists(expected.objectId, expected.element)))
  return stale.length === 0 ? [] : [{ query: pair.query.text, stale }]
})

/**
 * Signal ids as the plugins declare them (R23): a plant's variable path (every Halden unit runs the reference plant), a
 * weather quantity id, a grid `<assetId>.<quantity>` on an existing asset or a grid-wide `grid.<name>`; and plant I&C tags.
 */
export const signalCatalog = (pluginOf: (objectId: string) => string | undefined, weatherQuantityIds: ReadonlyArray<string>, gridAssetExists: (assetId: string) => boolean = () => true) => {
  const plant = referencePlantCatalog()
  const gridSignal = (signalId: string): boolean => /^grid\.[a-z-]+$/i.test(signalId)
    || (/^(.+)\.(loading|flow|voltage|energized|state|dispatch|served|exchange)$/.exec(signalId)?.slice(1, 2).every(gridAssetExists) ?? false)
  return {
    signalExists: (objectId: string, signalId: string): boolean => pluginOf(objectId) === 'process-plant' ? plant.signal(signalId)?.path === signalId
      : pluginOf(objectId) === 'weather' ? weatherQuantityIds.includes(signalId)
        : pluginOf(objectId) === 'electric-grid' ? gridSignal(signalId) : false,
    tagExists: (objectId: string, tag: string): boolean => pluginOf(objectId) === 'process-plant' && plant.signal(tag)?.tagId === tag,
  }
}

if (import.meta.main) {
  const [directory, ...rest] = Bun.argv.slice(2)
  if (!directory || !isAbsolute(directory)) throw new Error('Usage: LEITBILD_PROBE_ORIGIN=http://127.0.0.1:<port> bun scripts/display-eval/retrieval.ts <absolute-output-dir> [--seconds=240]')
  const seconds = Number(rest.find(argument => argument.startsWith('--seconds='))?.slice(10) ?? 240)
  const origin = process.env.LEITBILD_PROBE_ORIGIN
  if (origin === undefined || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname)) throw new Error('LEITBILD_PROBE_ORIGIN must be a loopback local stack')
  const request = async (path: string, body?: unknown): Promise<any> => {
    const response = await fetch(origin + path, { ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(120_000) })
    const text = await response.text()
    if (!response.ok) throw new Error(`${path}: ${response.status} ${text.slice(0, 400)}`)
    return JSON.parse(text)
  }
  const actor = { kind: 'human', id: 'retrieval-eval', displayName: 'Retrieval evaluation' }
  const invoke = (workspaceId: string, operationId: string, input: unknown, target: Record<string, unknown> = {}) =>
    request(`/api/workspaces/${workspaceId}/capabilities/${operationId}/invoke`, { ...target, input, actor })
  await mkdir(directory, { recursive: true })
  const scene = givenSceneOf((await fixtureScene('fixture:integrated-all-plugins'))!)
  const { workspace } = await request('/api/workspaces', { name: 'Retrieval evaluation (local)' })
  // Making the fixture a scene is its launch: it waits at its beginning.
  const resource = (await invoke(workspace.id, 'world.scene.create', { scene })).result.scene
  await invoke(workspace.id, 'world.scene.execution.set', { playback: 'paused' }, { resource })
  const presence = async () => (await request(`/api/workspaces/${workspace.id}/world/scenes/${encodeURIComponent(resource.id)}/presence`)).execution
  const target = Date.parse((await presence()).currentSimulationTime) + seconds * 1_000
  await invoke(workspace.id, 'world.scene.execution.advance', { minutes: seconds / 60, onComplete: 'pause' }, { resource })
  for (let waited = 0; ; waited += 2_000) { // patience, not a product limit
    const execution = await presence()
    if (execution.playback === 'paused' && Date.parse(execution.currentSimulationTime) >= target) break
    if (waited > 300_000) throw new Error('The scene did not reach its time within the deadline')
    await Bun.sleep(2_000)
  }
  const { objects } = await request(`/api/workspaces/${workspace.id}/world/scenes/${encodeURIComponent(resource.id)}/objects`)
  const { weatherQuantities } = await import('../../apps/world/src/plugins/weather/quantities.ts')
  const pairs = await loadPairs()
  // The grid assets the corpus names, as elements or inside its own refs, each asked of this scene's Grid.
  const assets = [...new Set(pairs.flatMap(pair => pair.expect.flatMap(expected => expected.kind === 'element' ? [expected.element]
    : expected.kind === 'ref' && expected.ref.startsWith('halden-four-unit#') ? [/#(.+)\.[a-z]+$/.exec(expected.ref)?.[1]].filter(id => id !== undefined && !id.startsWith('grid')) as string[] : [])))]
  const missing = new Set<string>()
  for (const assetId of assets) await invoke(workspace.id, 'world.electric-grid.asset.get', { gridId: 'halden-four-unit', assetId }, { resource }).catch(() => missing.add(assetId))
  const plugins = new Map((objects as ReadonlyArray<{ id: string; pluginId: string }>).map(object => [object.id, object.pluginId]))
  const known: Known = {
    objects: new Set(plugins.keys()),
    ...signalCatalog(id => plugins.get(id), weatherQuantities.map(quantity => quantity.id), assetId => !missing.has(assetId)),
    elementExists: (_objectId, element) => !missing.has(element),
  }
  const stale = stalePairs(pairs, known)
  if (stale.length > 0) {
    await Bun.write(join(directory, 'stale-pairs.json'), JSON.stringify(stale, null, 2))
    throw new Error(`${stale.length} pairs name what this scene does not hold; see stale-pairs.json`)
  }
  const results: SearchResult[] = []
  for (let start = 0; start < pairs.length; start += 8) {
    const batch = pairs.slice(start, start + 8)
    const { result } = await invoke(workspace.id, 'world.scene.observables.search', { queries: batch.map(pair => pair.query) }, { resource })
    for (const [index] of batch.entries()) {
      const answer = (result.results as ReadonlyArray<{ query: number; matches: ReadonlyArray<SearchMatch>; refused?: { code: string; message: string } }>).find(entry => entry.query === index)
      results.push({ matches: answer?.matches ?? [], ...(answer?.refused === undefined ? {} : { refused: answer.refused }) })
    }
  }
  const scored = scoreRecall(pairs, results)
  const keysPath = rest.find(argument => argument.startsWith('--keys='))?.slice('--keys='.length)
  const keyer = keysPath === undefined ? null : scoreWithKeyer(pairs, results, await Bun.file(keysPath).json() as KeyerSets)
  await Bun.write(join(directory, 'retrieval-results.json'), JSON.stringify({ origin, seconds, sceneId: resource.id, results }, null, 2))
  await Bun.write(join(directory, 'retrieval-summary.json'), JSON.stringify({ ...scored, ...(keyer === null ? {} : { keyer }) }, null, 2))
  console.log(JSON.stringify({ all: scored.all, byPlugin: scored.byPlugin, pass: scored.pass, misses: scored.misses.length, raw: scored.raw, ...(keyer === null ? {} : { keyer: { ...keyer, misses: keyer.misses.length } }) }, null, 2))
}

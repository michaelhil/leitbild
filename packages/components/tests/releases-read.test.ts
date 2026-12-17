// Releases read into a library: each frozen release is a component of its own, under its release's id, an edition after
// "@" ("seat@2"); a thing of a scene names the release it is. The corpus' release case (fixtures/corpus/23-release): a seat,
// and a desk station whose part is that seat; "changed" holds the seat at another height.
import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answers, body, faults, offers, read, release, resolve, type Release, type Scene } from '../src/index.ts'

const corpus = join(import.meta.dir, '..', 'fixtures', 'corpus', '23-release')
const root = (name: string) => join(corpus, name)
const of = (from: string, ref: string, id: string) => release(read([root(from)]), ref, { id }) as Release
const scene = (parts: Scene['parts']) => ({ format: 'scene/1', id: 'test', label: 'Test', conditions: {}, parts }) as Scene

test('a release is read under its id, an edition after "@", as the component it froze', () => {
  const first = of('core', 'seat', 'seat'), second = of('changed', 'seat', 'seat@2'), lib = read([], [first, second])
  expect(lib.findings).toEqual([])
  expect([...lib.comps.keys()]).toEqual(['seat', 'seat@2'])
  expect([resolve(lib, 'seat', 'seat-height').value, resolve(lib, 'seat@2', 'seat-height').value]).toEqual([0.47, 0.48])
  // frozen again, each is what was frozen (under another name, the edition's, which its files are filed under too)
  expect(release(lib, 'seat', { id: 'seat' })).toEqual(first)
  const again = release(lib, 'seat@2', { id: 'seat@2' }) as Release, filed = Object.entries(second.files).map(([f, sum]) => ['seat@2' + f.slice('seat'.length), sum])
  expect([again.limits, again.units, again.files, again.names.property]).toEqual([second.limits, second.units, Object.fromEntries(filed), second.names.property])
})
test('a thing names the release it is, and is offered what that release offers', () => {
  const app = answers(read([], [of('core', 'seat', 'seat'), of('changed', 'seat', 'seat@2')]))
  expect(faults(scene({ one: { is: 'seat', set: { cushion: 0.5 } }, two: { is: 'seat@2', set: { cushion: 0.5 } } }), app)).toEqual([])
  expect(faults(scene({ three: { is: 'seat@3' } }), app).map(f => f.code)).toEqual(['no-such-component'])
  expect(app.settings?.('seat@2')).toEqual({ cushion: { property: 'seat-height', allowed: [0.42, 0.54], unit: 'm' } })
})
test('a type a release reaches is shared when the library holds it as frozen; one frozen otherwise keeps the release out', () => {
  const station = of('core', 'desk-station', 'desk-station'), later = of('changed', 'desk-station', 'desk-station@2')
  const both = read([], [station, later]), own = (f: { where: string }) => f.where.startsWith('release ')
  expect([...both.comps.keys()]).toEqual(['desk-station', 'seat'])
  expect(both.findings).toEqual([{ level: 'error', code: 'release-differs', where: 'release desk-station@2', text: 'desk-station@2: it froze "seat" otherwise than this library holds it' }])
  // the roots hold the seat as the station froze it: the station's part is the library's own seat
  const shared = read([root('core')], [station])
  expect([shared.findings.filter(own), shared.comps.get('seat')!.files]).toEqual([[], ['core/seat/component.toml']])
  // a release takes the place of the roots' component of its name: what is installed is what was released
  const installed = read([root('core')], [of('changed', 'seat', 'seat')])
  expect([installed.findings.filter(own), resolve(installed, 'seat', 'seat-height').value]).toEqual([[], 0.48])
})
test('a component read from its release offers what the library\'s copy offers, its base\'s offers among them', () => {
  const at = mkdtempSync(join(tmpdir(), 'offers-')), write = (id: string, text: string) => { mkdirSync(join(at, id)); writeFileSync(join(at, id, 'component.toml'), text) }
  const origin = '[origin]\nmade = "agent"\nclass = "invented"\nevidence = "a test"\n'
  write('desk', `label = "Desk"\n${origin}[properties]\nheight = { value = "0.72 m", allowed = [0.65, 1.3] }\n[frames.top]\njoint = { type = "prismatic", axis = [0, 0, 1], position = "height" }\n[offers]\nfinish = { values = ["light", "dark"], label = "Finish" }\n`)
  write('long-desk', `label = "Long desk"\nis = "desk"\n${origin}[offers]\nlength = { values = [1.6, 2.4] }\n`)
  const lib = read([at]), installed = read([], ['desk', 'long-desk'].map(id => release(lib, id, { id }) as Release))
  const settings = (l: typeof lib, id: string) => offers(l, l.comps.get(id)!, body(l, id).frames).settings
  expect([lib.findings, installed.findings]).toEqual([[], []])
  expect([Object.keys(settings(lib, 'desk')), Object.keys(settings(lib, 'long-desk'))]).toEqual([expect.arrayContaining(['top', 'finish']), expect.arrayContaining(['length', 'finish'])])
  for (const id of ['desk', 'long-desk']) expect([id, settings(installed, id)]).toEqual([id, settings(lib, id)])
  // frozen again, each is what was frozen
  for (const id of ['desk', 'long-desk']) expect(release(installed, id, { id })).toEqual(release(lib, id, { id }))
})
test('a release id is a component\'s name and an edition; an id two releases have is read once', () => {
  const seat = of('core', 'seat', 'seat'), named = (id: string) => ({ ...seat, id })
  const lib = read([], [named('Seat'), named('seat@'), seat, seat])
  expect([...lib.comps.keys()]).toEqual(['seat'])
  expect(lib.findings.map(f => [f.code, f.where])).toEqual([['bad-name', 'release Seat'], ['bad-name', 'release seat@'], ['same-name', 'release seat']])
})

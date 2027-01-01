import { expect, test } from 'bun:test'
import { hasOwnCheck } from './own-check.ts'

/**
 * One word for one thing: words this repository gave up, each with the word that took its place. A file that still says
 * one, in its path or its text, fails here by name.
 */
const oldWords: ReadonlyArray<{ readonly old: RegExp; readonly now: string; readonly except?: RegExp }> = [
  { old: /einsatz/i, now: 'Fieldwork' },
  // The laws of the design site's machines lie in packages/workplace unchanged, each held equal to its file there by a test: their
  // words are that site's own, as they are in its folder. The exception goes again on the day the design site reads the package and
  // its own copies go.
  { old: /simulation[ -]?runs?(?!ning|time)/i, now: 'scene', except: /\.rs$|AGENTS\.md$|^packages\/workplace\/src\/laws\// },
  // The English word stays where it is not ours: the procedures' own examples, Planning's frozen
  // case, the reactor's Rust (its text is part of its digest), and the instructions for assistants, which only the owner changes.
  // The folders of the scenario model are built beside the old code and say its word; the old code does not, until its day.
  // A package.json may name the package it uses, and the release names the packages it carries.
  { old: /scenario/i, now: 'scene, prepared scene or compiled scene', except: /^packages\/procmd\/|train-a-case-v0\.2\.json$|\.rs$|AGENTS\.md$|^packages\/(scenario|view)\/|^scripts\/(check-boundaries\.ts|slow-tests\.json|local-stack(-smoke)?\.ts)$|^NOTICE\.md$|(^|\/)package\.json$|^apps\/leitbild\/scripts\/(deploy(\.test)?|release-on-server|start-scenarios(\.test)?)\.ts$|^apps\/world\/src\/(session-server|engines|scenarios|views)\/|^apps\/leitbild\/src\/((letting-in|scenario-page)\/|ui\/front-lead(\.test)?\.ts$)|^apps\/agents\/src\/(conversation\/|in-a-role\/|tools\/built-in\/session-tools)|^packages\/integration-tests\/tests\/(talk-in-a-session|ai-in-a-role|assistant-beside-a-session)|^scripts\/assistant-trial/ },
  // A battery pack or the pressed pack of plates in a heat exchanger is another thing. The reference designs keep their text and
  // their wiki address, world/packs/process-plant/reference-designs: LD-01's evidence names wiki commits that hold its pages there.
  { old: /(?<![a-zA-Z])packs?(?![a-z]|(?:\/|%2F)process-plant(?:\/|%2F)reference-designs)|Packs?(?![a-z])|(?<![A-Z])PACKS?(?![A-Z])/, now: 'plugin', except: /^packages\/(components\/src\/common|street)\/|^packages\/components\/tests\/cooling-water-heat-exchanger|reference-design|scripts\/ld01-|map-symbols\/catalog\.json$|^apps\/world\/native\/|^apps\/world\/src\/scenarios\/definitions\/|AGENTS\.md$/ },
]
/** This test names them, and bun.lock holds other people's names. An app with a check of its own keeps its own words (OWN_CHECK). */
const speakOfThem = new Set(['scripts/old-words.test.ts', 'bun.lock'])

test('no file says a word that was given up', async () => {
  const root = Bun.fileURLToPath(new URL('../', import.meta.url))
  const listed = Bun.spawnSync(['git', 'ls-files', '-z'], { cwd: root })
  expect(listed.exitCode).toBe(0)
  const files = listed.stdout.toString().split('\0').filter(file => file !== '' && !speakOfThem.has(file) && !hasOwnCheck(file))
  const found: string[] = []
  for (const file of files) {
    const source = Bun.file(`${root}${file}`)
    // A picture or a map has a path to read, and no text; a file removed but not yet committed has neither.
    const text = await source.exists() && !/\.(webp|png|jpg|ico|woff2?|pmtiles|bin|gz|glb)$/.test(file) ? await source.text() : ''
    for (const { old, now, except } of oldWords) if (!except?.test(file) && (old.test(file) || old.test(text))) found.push(`${file}: ${old.source} is now ${now}`)
  }
  expect(files.length).toBeGreaterThan(1_000)
  expect(found).toEqual([])
})

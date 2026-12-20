import { expect, test } from 'bun:test'

/**
 * One word for one thing: words this repository gave up, each with the word that took its place. A file that still says
 * one, in its path or its text, fails here by name.
 */
const oldWords: ReadonlyArray<{ readonly old: RegExp; readonly now: string }> = [
  { old: /einsatz/i, now: 'Fieldwork' },
]
/** This test names them, and bun.lock holds other people's names. */
const speakOfThem = new Set(['scripts/old-words.test.ts', 'bun.lock'])

test('no file says a word that was given up', async () => {
  const root = new URL('../', import.meta.url).pathname
  const listed = Bun.spawnSync(['git', 'ls-files', '-z'], { cwd: root })
  expect(listed.exitCode).toBe(0)
  const files = listed.stdout.toString().split('\0').filter(file => file !== '' && !speakOfThem.has(file))
  const found: string[] = []
  for (const file of files) {
    const source = Bun.file(`${root}${file}`)
    // A picture or a map has a path to read, and no text; a file removed but not yet committed has neither.
    const text = await source.exists() && !/\.(webp|png|jpg|ico|woff2?|pmtiles|bin|gz|glb)$/.test(file) ? await source.text() : ''
    for (const { old, now } of oldWords) if (old.test(file) || old.test(text)) found.push(`${file}: ${old.source} is now ${now}`)
  }
  expect(files.length).toBeGreaterThan(1_000)
  expect(found).toEqual([])
})

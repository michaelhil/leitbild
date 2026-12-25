#!/usr/bin/env bun
// Leitfaden from the command line. `describe` tells an agent everything it needs to write a piece.
import { join, resolve } from 'node:path'
import { FORMAT, WORDS } from '../src/form.ts'
import { putLive, release } from './server.ts'
import { build, serve } from './site.ts'
import { parcel, type Parcel, putHere } from './store.ts'

const [, , what, ...rest] = process.argv
const option = (name: string): string | undefined => { const i = rest.indexOf(`--${name}`); return i < 0 ? undefined : rest[i + 1] }
const [first] = rest.filter((a, i) => !a.startsWith('--') && (!rest[i - 1]?.startsWith('--') || rest[i - 1] === '--live'))
const stop = (...lines: string[]): never => { console.error(lines.join('\n')); process.exit(1) }

const HELP = `Leitfaden plays films and tutorials, each under a link of its own.

  describe                             every word a piece may use, with an example
  check <piece.json> --films <folder>  what is wrong or doubtful, without sending anything
  put <piece.json> --films <folder> --live
                                       sends it to leitfaden.mightwork.ai and says its link; whoever has the link can see it
  put <piece.json> --films <folder> --to <folder>
                                       the same into a data folder on this computer, for a look
  release                              puts the page itself live, from a checked commit on main
  build <folder>                       builds the page
  serve <data folder> [--port 4390]    shows a site on this computer, at 127.0.0.1 only

--films is the film kit's folder of finished films: <folder>/<film>/record.json lies beside each.`

const EXAMPLE = { arranged: { format: FORMAT, label: 'The quarry in one minute', parts: { film: { is: 'film', set: { film: 'quarry-tour' } } }, guides: { tour: { label: 'The tour', when: 'start', layout: ['main main side', 'card card card'], steps: [
  { label: 'Watch how the two work together', show: 'film', answers: [{ text: 'How the digging is worked out', when: { film: 'digging' }, at: [0.3, 0.2], show: { side: 'https://synergon.mightwork.ai/wiki/77-wheel-loader/driving-and-lessons.html' } }] },
  { label: 'Who loads whom?', answers: [{ text: 'The loader fills the truck', right: true }, { text: 'The truck fills the loader', say: 'It is the other way round.', go: 'film.digging' }] },
  { label: 'What now?', answers: [{ text: 'The digging once more', show: 'film.digging' }, { text: 'Finish', go: 'end' }] }] } } }, told: { notes: { brief: 'For whom, and what they can do afterwards.', history: 'How it came about.', open: 'What is not done or not tried.' } } }

const describe = () => {
  const titles: Record<string, string> = { arranged: 'The piece (`arranged`)', film: 'A thing: {"is": "film", "set": ...}', picture: 'A thing: {"is": "picture", "set": ...}', guide: 'A guide', step: 'A step', answer: 'An answer' }
  const words = Object.entries(WORDS).map(([k, t]) => `${titles[k]}\n${Object.entries(t).map(([w, s]) => `  ${w.padEnd(11)}${s}`).join('\n')}`).join('\n\n')
  return `${words}

How it goes
  A step that shows a film is over when the film is. A step with buttons is over when one is chosen that shows nothing; a question when the right one
  is. Everything else waits for "Go on". A question never stands in the step that shows a film; put it into the next.
  Names of a film: a chapter ("quarry") is the whole of it; a moment ("quarry/dig") goes to the end of its chapter; "a to b" goes from one
  to the other. The film kit's record lists them. Seconds never stand in a piece: they move whenever the film is cut anew.
  A label (text + when) stops the film when pressed, and closing what it showed lets the film go on. Something with \`when\` alone appears and
  goes by itself; it must not cover the film. What is said to an answer that goes somewhere is read there.
  A film's last picture stays until another step shows something. \`show\` in an answer comes back; \`go\` does not.
  Answers of a question are mixed; after two wrong ones the right one is shown and the way goes on.
  Pages of the Synergon wiki stand inside the piece; every other address opens in a tab of its own.
  Never put an edit link, a token or a name of a customer into a piece: whoever has its link can read it.

An example
${JSON.stringify(EXAMPLE, null, 1)}`
}
const parcelOf = async (): Promise<Parcel> => {
  if (!first) return stop('Which piece? Give the path of its piece.json.')
  const got = await parcel(resolve(first), resolve(option('films') ?? stop('Where are the films? Give --films <folder>.')))
  if (Array.isArray(got)) return stop(`${got.length} to put right:`, ...got.map(f => `  ${f}`))
  for (const d of got.doubts) console.log(`  look at: ${d}`)
  return got
}

if (what === 'describe') console.log(describe())
else if (what === 'check') { await parcelOf(); console.log('Nothing is wrong.') }
else if (what === 'put' && rest.includes('--live')) await putLive(await parcelOf())
else if (what === 'release') await release()
else if (what === 'put') {
  const to = resolve(option('to') ?? stop('Where to? Give --live, or --to <data folder>.')), p = await parcelOf(), { version, changed, sent } = await putHere(p, to)
  console.log(changed ? `Version ${version} is there; ${(sent / 1e6).toFixed(1)} MB were new.` : `Nothing changed; it is still version ${version}.`); console.log(`/${p.id}`)
} else if (what === 'build') { await build(resolve(first ?? stop('Into which folder?'))); console.log('The page is built.') }
else if (what === 'serve') {
  const site = join(import.meta.dir, '../dist'); await build(site)
  const server = serve({ site, data: resolve(first ?? stop('Which data folder?')) }, Number(option('port') ?? 4390)); console.log(`http://127.0.0.1:${server.port}/<address of a piece>`)
} else { console.log(HELP); process.exit(what === undefined || what === 'help' ? 0 : 1) }

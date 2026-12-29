// The trial of the assistant beside a session: 50 questions, each judged by what the session itself says. What a good answer is, and what
// it takes to pass, stands in assistant-trial/what-is-good.md and was set before the first run.
//
//   bun --no-env-file run scripts/assistant-trial.ts --out <folder> --script                    all of it with a script in place of the model: no key, no money
//   bun run scripts/assistant-trial.ts --out <folder> --yes-with-the-real-model --first 3       three questions to the real model
//   bun run scripts/assistant-trial.ts --out <folder> --yes-with-the-real-model                 all 50
//
//   --again      goes on in a folder that has answers: only what has none yet is asked, and the money counts on from what was spent
//   --limit <d>  stops earlier than at 10 dollars. Nothing makes it stop later.
//
// It ends by itself at the limit and after three questions in a row with no answer; Ctrl+C or a file named "stop" in the folder ends it
// too. Each time what there is so far stands in the folder: answers.jsonl, money.json and result.md, the page to read.

import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { DEFAULT_MODEL_ID, DEFAULT_REASONING_EFFORT } from '../apps/agents/src/llm/models/catalog.ts'
import { knowledgeSnapshotPath } from '../packages/knowledge/src/index.ts'
import { LIMIT, countsMoney } from './assistant-trial/counter.ts'
import { realModel, scriptedModel } from './assistant-trial/models.ts'
import { QUESTIONS } from './assistant-trial/questions.ts'
import { pageOf } from './assistant-trial/result.ts'
import { atOnceIn, files, linesIn, run, toAsk, writePage } from './assistant-trial/run.ts'

const main = async (): Promise<void> => {
  const { values: said } = parseArgs({
    options: { out: { type: 'string' }, script: { type: 'boolean', default: false }, first: { type: 'string' }, again: { type: 'boolean', default: false }, limit: { type: 'string' }, 'yes-with-the-real-model': { type: 'boolean', default: false } },
  })
  const isReal = !said.script, first = said.first === undefined ? QUESTIONS.length : Number(said.first), limit = said.limit === undefined ? LIMIT : Number(said.limit), tell = (words: string): void => console.log(`[trial] ${words}`)
  if (said.out === undefined) throw new Error('Say where the result goes: --out <folder>')
  if (!Number.isInteger(first) || first < 1 || first > QUESTIONS.length) throw new Error(`--first is a whole number from 1 to ${QUESTIONS.length}`)
  if (!(limit > 0 && limit <= LIMIT)) throw new Error(`--limit is above 0 and at most ${LIMIT} dollars`)
  if (isReal && !said['yes-with-the-real-model']) throw new Error('This would ask the real model, which costs money. Say --yes-with-the-real-model, or --script to try all of it without one')
  if (!isReal && said['yes-with-the-real-model']) throw new Error('Say --script or --yes-with-the-real-model, not both')

  // The assistant looks things up in the wiki; without it the trial would be of another assistant.
  const wiki = knowledgeSnapshotPath(resolve(import.meta.dir, '..'))
  if (!existsSync(wiki)) {
    const missing = `The wiki is not here (${wiki}): make it with "bun run knowledge:publish".`
    if (isReal) throw new Error(`${missing} Nothing was started and nothing was spent.`)
    tell(`${missing} The script does not need it; the real model does.`)
  }

  const out = resolve(said.out), at = files(out)
  await mkdir(out, { recursive: true })
  const before = await linesIn(at.lines)
  if (!said.again && (before.length > 0 || existsSync(at.money))) throw new Error(`${out} has the result of a run already. Take another folder, or say --again to ask only what has no answer yet`)
  if (existsSync(at.stop)) throw new Error(`${at.stop} is there, which stops the trial: remove it first`)
  const asks = toAsk(QUESTIONS, before, first)
  if (asks.length === 0) { tell('Every question has its answer. Nothing is asked.'); return }

  const stopped = new AbortController(), stops = (): string | undefined => (stopped.signal.aborted ? 'it was stopped with Ctrl+C' : existsSync(at.stop) ? 'it was stopped by the file "stop"' : undefined)
  const model = isReal ? await realModel(DEFAULT_MODEL_ID) : scriptedModel()
  try {
    const counter = countsMoney(model.router, { file: at.money, by: isReal ? 'the real model' : 'a script', limit, stops, tell })
    // The first time it ends in order, with the page; whoever presses it again wants out at once, and the money is written down already.
    const interrupts = (): void => { if (stopped.signal.aborted) process.exit(130); tell('Stopping: what there is so far is written down.'); stopped.abort(new Error('stopped')) }
    process.on('SIGINT', interrupts)
    tell(`${asks.length} questions to ${isReal ? `${DEFAULT_MODEL_ID}, effort ${DEFAULT_REASONING_EFFORT}` : 'a script'}; at most ${limit} dollars, ${(counter.money().spent).toFixed(4)} of them spent before`)
    const ended = await run({ out, asks, counter, model, until: stopped.signal, stops, tell })
    process.off('SIGINT', interrupts)
    await writePage(out, pageOf({ lines: await linesIn(at.lines), money: counter.money(), ended, model: DEFAULT_MODEL_ID, questions: QUESTIONS, atOnce: await atOnceIn(at.atOnce) }))
    tell(`${ended === undefined ? 'All asked' : `Ended early: ${ended}`}. ${counter.money().spent.toFixed(4)} dollars${isReal ? '' : ' of the script, which cost nothing'}. Read ${at.page}`)
    if (ended !== undefined) process.exitCode = 1
  } finally { model.stop() }
}

if (import.meta.main) {
  try { await main() } catch (failure) { console.error(failure instanceof Error ? failure.message : String(failure)); process.exitCode = 1 }
}

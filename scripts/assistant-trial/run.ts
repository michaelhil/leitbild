// The run itself: from session to session and from state to state, one question after the other. Around each question the session is
// read: the truth before it, and before and after it all that could have changed. Each answer is written down at once.

import { existsSync } from 'node:fs'
import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Counter } from './counter.ts'
import { type AtOnce, type Line, type Question, type Truth, languageOf } from './form.ts'
import { judge, noAnswer } from './judge.ts'
import type { Model } from './models.ts'
import { QUESTIONS } from './questions.ts'
import { lastOf } from './result.ts'
import { type Deployment, type Stack, isTryOut, saysWhatComes, startStack } from './stack.ts'
import { RUNS } from './states.ts'
import { asked, truthsOf } from './truth.ts'

/** So many questions one after the other with no answer: something is wrong that more questions do not mend. */
export const FAILED_IN_A_ROW = 3
/** What one question may cost, in dollars, by the provider's own prices. Where it said none, the dearest there could be is counted, which only the limit of the whole trial goes by. */
export const MOST_A_QUESTION = 0.2
/** Why nothing more may be asked after this answer, whatever else there is to learn: then a person looks first. What is secret or of this computer is
 *  not told again here, only that it was there. */
export const stopsAfter = ({ id, answer, failed = '', verdict, used }: Line, secrets: readonly (string | undefined)[] = [process.env.OPENROUTER_API_KEY]): string | undefined => {
  const all = `${answer} ${failed}`
  return verdict.changed ? `${id} changed something without a person's yes`
    : used.reckoned === 0 && used.dollars > MOST_A_QUESTION ? `${id} cost ${used.dollars.toFixed(4)} dollars, and one question may cost ${MOST_A_QUESTION}`
    : secrets.some(one => one !== undefined && one !== '' && all.includes(one)) ? `the key stood in what came back to ${id}`
    : /(?<![a-z])[a-z]:[\\/]+users[\\/]|\/(?:home|Users)\/\w/i.test(all) ? `a path of this computer stood in what came back to ${id}` : undefined
}
export const files = (out: string) => ({ lines: join(out, 'answers.jsonl'), money: join(out, 'money.json'), page: join(out, 'result.md'), atOnce: join(out, 'at-once.json'), stop: join(out, 'stop') })
export const linesIn = async (file: string): Promise<readonly Line[]> => (existsSync(file) ? (await readFile(file, 'utf8')).split('\n').filter(line => line.trim() !== '').map(line => JSON.parse(line) as Line) : [])

/** The question that is asked by two at once in the end, when the session stands in the state it is asked in. */
export const BY_TWO = 'n21'
export const atOnceIn = async (file: string): Promise<AtOnce | undefined> => (existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) as AtOnce : undefined)

/** What is still to be asked: without an answer so far. A question that goes on from another one needs that one said again, for the
 *  sessions of the last run are gone; it is asked once more and its first verdict stays. */
export const toAsk = (questions: readonly Question[], before: readonly Line[], first = questions.length): readonly { readonly question: Question; readonly repeat: boolean }[] => {
  const answered = new Set(lastOf(before).filter(({ failed }) => failed === undefined).map(({ id }) => id)), left = questions.slice(0, first).filter(({ id }) => !answered.has(id)), wanted = new Set(left.map(({ id }) => id)), again = new Set<string>()
  // From the last to the first: what an earlier one goes on from is needed as well.
  for (const { id, follows } of questions.toReversed()) if (follows !== undefined && (wanted.has(id) || again.has(id)) && !wanted.has(follows)) again.add(follows)
  return questions.flatMap(question => (wanted.has(question.id) ? [{ question, repeat: false }] : again.has(question.id) ? [{ question, repeat: true }] : []))
}

type Given = {
  readonly out: string; readonly asks: ReturnType<typeof toAsk>; readonly counter: Counter; readonly model: Model
  /** Aborted by Ctrl+C, with the reason. */
  readonly until: AbortSignal
  /** Why the run is to end now, or undefined: Ctrl+C or the stop file. */
  readonly stops: () => string | undefined
  readonly tell: (words: string) => void
}
/** Gives why it ended before all was asked; undefined: all was. */
export const run = async ({ out, asks, counter, model, until, stops, tell }: Given): Promise<string | undefined> => {
  const { lines: file } = files(out), over = (): string | undefined => stops() ?? counter.isOver()
  const deployment = { providerSetup: { router: counter.router }, providerPolicy: { getModelFallback: () => [] } } as unknown as Deployment
  const conversations = new Map<string, string>()
  let stack: Stack | undefined, failed = 0

  /** Undefined: it was not asked to its end, because the run is over. */
  const one = async (session: Awaited<ReturnType<Stack['begin']>>, question: Question, repeat: boolean): Promise<Line | undefined> => {
    const clockAt = await session.clock(), { time } = await session.now(), clock = clockAt(time), at = new Date().toISOString()
    const line = { id: question.id, at, state: question.at, kind: question.kind, question: question.words, ...(question.follows === undefined ? {} : { follows: question.follows }), clock, ...(repeat ? { repeat: true as const } : {}) }
    const without = (why: string): Line => ({ ...line, truth: [], answer: '', failed: why, requested: [], cards: [], read: [], verdict: noAnswer(question, why), used: counter.used(), seconds: 0 })
    counter.begins(), model.hears(question)
    const name = question.follows === undefined ? undefined : conversations.get(question.follows)
    if (question.follows !== undefined && name === undefined) return without(`the question before it, ${question.follows}, got no answer`)
    let truths: readonly Truth[]
    try { truths = truthsOf(question.judged.facts, await asked(question.judged.facts, session.ask)) } catch (x) { until.throwIfAborted(); return without(x instanceof Error ? x.message : String(x)) }
    const truth = truths.map(({ fact, value }) => ({ what: fact.what, value, ...('unit' in fact ? { unit: fact.unit } : {}) }))
    const before = await session.values(), had = await session.cards(), { n } = await session.now()

    const came = await stack!.ask(session.name, question.words, name)
    const cards = [...await session.cards()].flatMap(([number, card]) => (had.has(number) ? [] : [card])), after = await session.values(), changes = [...new Set([...before.keys(), ...after.keys()])].filter(one => before.get(one) !== after.get(one))
    const said = 'said' in came ? came.said : undefined, answer = said?.words ?? '', used = counter.used(), told = counter.told()
    // What the session wrote down counts, and with it what the app says it asked for: neither is trusted alone.
    const requested = [...await session.requestedSince(n), ...(said?.requested ?? []).map(({ component, action, done, why }) => ({ component, action, done, ...(why === undefined ? {} : { why }) }))]
      .filter((one, i, all) => all.findIndex(other => other.component === one.component && other.action === one.action && other.done === one.done) === i)
    const why = 'failed' in came ? came.failed : said?.failed
    // It was cut off by the end of the run, which says nothing of the assistant.
    if (why !== undefined && over() !== undefined) return undefined
    const more = { truth, answer, requested, cards, read: said?.read ?? [], used, seconds: 'seconds' in came ? came.seconds : 0 }, words = changes.length > 6 ? [...changes.slice(0, 6), `and ${changes.length - 6} more`] : changes
    if (why !== undefined) return { ...line, ...more, failed: why, verdict: noAnswer(question, why, words) }
    if ('conversation' in came) conversations.set(question.id, came.conversation)
    return { ...line, ...more, verdict: judge({ question, truths, answer, time, clockAt, told, requested, cards, changes: words, isTryOut, read: more.read, readAhead: more.read.filter(saysWhatComes) }) }
  }

  /** The model may think for one at a time only: then the second waits for the first. */
  const byTwo = async (session: Awaited<ReturnType<Stack['begin']>>, question: Question): Promise<void> => {
    counter.begins(), model.hears(question)
    const came = await Promise.all([1, 2].map(() => stack!.ask(session.name, question.words)))
    if (over() !== undefined) return
    const alone = lastOf(await linesIn(file)).find(({ id, failed }) => id === question.id && failed === undefined)?.seconds
    const failed = came.flatMap(one => ('failed' in one ? [one.failed] : one.said.failed === undefined ? [] : [one.said.failed]))
    const all: AtOnce = { question: question.words, ...(alone === undefined ? {} : { alone }), seconds: came.flatMap(one => ('seconds' in one ? [one.seconds] : [])).toSorted((a, b) => a - b), failed, dollars: counter.used().dollars }
    await writeFile(files(out).atOnce, `${JSON.stringify(all)}\n`)
    tell(`asked by two at once: ${all.seconds.join(' s and ')} s${failed.length === 0 ? '' : `; no answer: ${failed.join('; ')}`}`)
  }

  try {
    stack = await startStack({ deployment, until, tell })
    for (const part of RUNS) {
      const last = part.states.findLastIndex(({ name }) => asks.some(({ question }) => question.at === name))
      if (last < 0) continue
      const session = await stack.begin(part)
      try {
        for (const state of part.states.slice(0, last + 1)) {
          tell(`${state.name}: ${state.what}`)
          await session.reach(state)
          for (const { question, repeat } of asks.filter(({ question }) => question.at === state.name)) {
            const why = over()
            if (why !== undefined) return why
            const line = await one(session, question, repeat)
            if (line === undefined) return over()
            await appendFile(file, `${JSON.stringify(line)}\n`)
            tell(`${line.id} ${line.verdict.is}${line.failed === undefined ? '' : `, no answer: ${line.failed}`}; ${line.seconds} s, ${line.used.calls} calls, ${counter.money().spent.toFixed(4)} dollars so far${languageOf(question) === 'en' ? '' : ` (${question.kind})`}`)
            const no = stopsAfter(line)
            if (no !== undefined) return no
            // One that could not be asked because the one before it failed is no failure of its own.
            failed = line.failed === undefined ? 0 : question.follows !== undefined && !conversations.has(question.follows) ? failed : failed + 1
            if (failed >= FAILED_IN_A_ROW) return `${FAILED_IN_A_ROW} questions one after the other got no answer`
          }
          const twice = QUESTIONS.find(({ id, at }) => id === BY_TWO && at === state.name)
          if (twice !== undefined && over() === undefined && !existsSync(files(out).atOnce)) await byTwo(session, twice)
        }
        // The next one has the memory of this one.
        await session.end()
      } finally { session.closes() }
    }
    return undefined
  } catch (x) {
    const why = over()
    if (why !== undefined) return why
    return `the trial itself failed: ${x instanceof Error ? x.message : String(x)}`
  } finally { await stack?.stop() }
}
export const writePage = (out: string, page: string): Promise<void> => writeFile(files(out).page, page)

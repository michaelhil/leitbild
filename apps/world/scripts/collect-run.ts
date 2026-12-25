// Collects what one played session left behind into one file, for a study: who sat there (a code, never a name), which block and place in
// the order it was, and everything the session kept, on the scene's clock. It reads; it changes nothing in the session.
//
//   bun apps/world/scripts/collect-run.ts --session <address> --participant P01 --block 2 --order 3 --out <new file>
//
// <address> is the session's own in World's API: http://<host>/api/workspaces/<workspace>/world/scenes/<session>. Pause the session first:
// a file taken from one that plays would hold its parts from different moments, and is refused.
import { existsSync } from 'node:fs'
import { z } from 'zod'

const PAGE = 5_000

const optionsSchema = z.object({
  session: z.string().url('--session is the address of the session in World\'s API').transform(address => address.replace(/\/+$/, '')),
  participant: z.string().regex(/^[A-Za-z]{1,3}\d{1,4}$/, '--participant is a code: one to three letters and a number, such as P01; never a name'),
  block: z.coerce.number().int().positive('--block is a whole number from 1'),
  order: z.coerce.number().int().positive('--order is a whole number from 1'),
  out: z.string().min(1, '--out names the file to write'),
}).strict()
export type CollectOptions = z.output<typeof optionsSchema>

/** The options in a command's words; thrown in words when one is missing, unknown or said twice. */
export const collectOptions = (words: ReadonlyArray<string>): CollectOptions => {
  const said: Record<string, string> = {}
  for (let at = 0; at < words.length; at += 2) {
    const name = /^--([a-z]+)$/.exec(words[at] ?? '')?.[1], value = words[at + 1]
    if (name === undefined || value === undefined) throw new Error(`"${words[at]}" is not an option with a value`)
    if (said[name] !== undefined) throw new Error(`--${name} is said twice`)
    said[name] = value
  }
  const read = optionsSchema.safeParse(said)
  if (!read.success) throw new Error(read.error.issues.map(issue => issue.code === 'invalid_type' ? `--${issue.path.join('.')} is missing` : issue.message).join('; '))
  return read.data
}

const sessionSchema = z.object({ id: z.string(), snapshot: z.object({ clock: z.object({ paused: z.boolean(), currentTime: z.string() }).passthrough(), objects: z.array(z.unknown()) }).passthrough(), scene: z.unknown() })
const eventsSchema = z.object({ events: z.array(z.object({ seq: z.number().int() }).passthrough()) }).passthrough()
const historySchema = z.object({ status: z.unknown(), series: z.array(z.object({ id: z.string() }).passthrough()).nullable() })
const samplesSchema = z.object({ samples: z.array(z.object({ sequence: z.number().int() }).passthrough()), hasMore: z.boolean(), nextBeforeSequence: z.number().int().nullable(), retainedFromSequence: z.number().int().nullable() }).passthrough()

export type Read = (path: string) => Promise<unknown>

/** Everything the session kept. `read` gets a path under the session's address. */
export const collectRun = async (read: Read, who: Omit<CollectOptions, 'out' | 'session'>, collectedAt: string) => {
  const session = sessionSchema.parse(await read(''))
  if (!session.snapshot.clock.paused) throw new Error('The session is playing: pause it first, so that all parts of the file are from one moment')
  const { events } = eventsSchema.parse(await read('/events'))
  const history = historySchema.parse(await read('/history'))
  if (history.series === null) throw new Error('The session\'s recording cannot be read, so this file would lack the truth of the run')
  const pages: Array<z.output<typeof samplesSchema>['samples']> = []
  let lost = false
  if (history.series.length > 0) {
    for (let before: number | null = null, more = true; more;) {
      const page = samplesSchema.parse(await read(`/history/samples?mode=raw&limit=${PAGE}${before === null ? '' : `&beforeSequence=${before}`}`))
      pages.push(page.samples); // The first sample of a session's recording is number 1; a recording that is full drops its oldest.
      lost = (page.retainedFromSequence ?? 1) > 1
      more = page.hasMore && page.nextBeforeSequence !== null; before = page.nextBeforeSequence
    }
  }
  const samples = pages.flat().sort((a, b) => a.sequence - b.sequence)
  const after = sessionSchema.parse(await read(''))
  if (!after.snapshot.clock.paused || after.snapshot.clock.currentTime !== session.snapshot.clock.currentTime) throw new Error('The session went on while it was read: pause it and collect again')
  return {
    format: 'collected-run/1' as const, ...who, collectedAt, session,
    /** Whether the recording had already dropped its oldest samples: then the truth of the run's beginning is missing. */
    recordingLostItsBeginning: lost,
    events, recording: { ...history, samples },
  }
}

if (import.meta.main) {
  try {
    const { out, session, ...who } = collectOptions(Bun.argv.slice(2))
    if (existsSync(out)) throw new Error(`${out} exists already: a run's file is never written over`)
    const run = await collectRun(async path => {
      const response = await fetch(`${session}${path}`)
      if (!response.ok) throw new Error(`${session}${path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
      return await response.json()
    }, who, new Date().toISOString())
    await Bun.write(out, JSON.stringify(run))
    console.log(`${out}: ${run.events.length} events, ${run.recording.samples.length} samples in ${run.recording.series?.length ?? 0} series, ${run.session.snapshot.objects.length} objects${run.recordingLostItsBeginning ? '. The recording had dropped its oldest samples: the beginning is missing' : ''}`)
  } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exit(1) }
}

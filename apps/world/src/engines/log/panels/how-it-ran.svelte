<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { untrack } from 'svelte'
  import Course from '../../../views/Course.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { inMinutes } from '../../../views/visuals.ts'
  import { HOLDS, type Kept, coursesIn, lengthsOf, readFrom } from '../seen.ts'

  /** How the numbers a log wrote have run, on its card: one at a time, over the last minutes. A role is not told its lines, so they are read here, and
   *  only while the card is open: once back, and then what is new. */
  const { held, all, definitions, time, date, looksAt }: PanelGiven = $props()
  /** So many real seconds lie between two readings, at least. */
  const PAUSE = 2
  const lengths = $derived(lengthsOf(held.parameters?.back))
  /** `upTo`: the time of the session at which what is held was read. */
  let chosen = $state<number>(), kept = $state.raw<Kept>(), upTo = $state(0), wrong = $state(false)
  const seconds = $derived(chosen ?? lengths[0]!)
  /** What is read now, for how long back, up to which time of the session, and when that was. Another length, or a session that went back, begins anew. */
  let turn = 0, reads = false, of = 0, was = -Infinity, at = -Infinity, later: ReturnType<typeof setTimeout> | undefined
  /** Once more after the pause, also where the time of the session stands by then: else what was written last would be missing. */
  const soon = (): void => { later ??= setTimeout(() => { later = undefined; void read(seconds, time) }, PAUSE * 1000) }
  const read = async (length: number, now: number): Promise<void> => {
    if (length !== of || now < was) of = length, turn += 1, reads = false, kept = undefined, at = -Infinity
    was = now
    if (looksAt === undefined || reads) return
    if (Date.now() - at < PAUSE * 1000) return soon()
    const its = turn
    reads = true, at = Date.now()
    const next = await readFrom(looksAt, held.name, length, kept).catch(() => undefined)
    if (its !== turn) return
    reads = false, wrong = next === undefined
    if (next !== undefined) kept = next, upTo = now
    if (next === undefined || was > now) soon()
    // What was not read to its end is read on at once, also while the time of the session stands.
    if (next?.isWhole === false) at = -Infinity, void read(length, was)
  }
  $effect(() => { const now = time, length = seconds; untrack(() => void read(length, now)) })
  $effect(() => () => { turn += 1; clearTimeout(later) })
  const found = $derived(coursesIn(kept?.lines ?? [], held.name, { all, definitions })), from = $derived(Math.max(0, upTo - seconds))
</script>

<div class="ran">
  {#if looksAt === undefined}<p class="quiet">What it wrote is not read here.</p>
  {:else}
    {#if lengths.length > 1}<label>The last <select value={seconds} onchange={event => { chosen = Number(event.currentTarget.value) }}>{#each lengths as one (one)}<option value={one}>{inMinutes(one)}</option>{/each}</select></label>{/if}
    {#if found.courses.length > 0}<Course courses={found.courses} word="How it ran:" says={when => timeInWords(when, date, time)} held={{ for: HOLDS, from, until: Math.max(upTo, from + 1) }} />
    {:else if wrong}<p class="quiet">What it wrote could not be read. It is asked for again.</p>
    {:else if kept?.isWhole !== true}<p class="quiet">Looking …</p>
    {:else}<p class="quiet">It has written no number in that time.</p>{/if}
    {#if found.others.length > 0}<p class="quiet">No numbers, and so not drawn: {found.others.join(', ')}. They are among its last lines.</p>{/if}
  {/if}
</div>

<style>.ran { display: grid; gap: 8px; min-width: 0; } p { overflow-wrap: anywhere; }</style>

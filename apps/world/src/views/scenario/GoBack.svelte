<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { forward, offered } from './back.ts'

  /** Sets the session back, for everyone in it, to a time at which it kept itself; and says so where it was set back (76). */
  const { goesBackTo, time, date, went, does }: {
    readonly goesBackTo: readonly number[] | undefined; readonly time: number; readonly date: string | undefined
    /** The time it was set back to last, as this page was told it. */
    readonly went: number | undefined
    /** Left out: none of this agent's roles may. */
    readonly does: ((to: number) => Promise<void>) | undefined
  } = $props()
  let waits = $state(false)
  const back = $derived(offered(goesBackTo, time)), later = $derived(forward(goesBackTo, time)), SAYS_SO = 60
  const goes = async (to: number): Promise<void> => { waits = true; try { await does?.(to) } finally { waits = false } }
</script>

{#if went !== undefined && time < went + SAYS_SO}<p role="status">Went back to {timeInWords(went, date, time)}.</p>{/if}
{#if does !== undefined && (back.length > 0 || later !== undefined)}
  <div role="group" aria-label="Go back, for everyone in the session">
    {#each back as { minutes, to } (minutes)}<button type="button" disabled={waits} onclick={() => goes(to)}>Go back {minutes} {minutes === 1 ? 'minute' : 'minutes'}, to {timeInWords(to, date, time)}</button>{/each}
    {#if later !== undefined}<button type="button" disabled={waits} onclick={() => goes(later)}>Forward again, to {timeInWords(later, date, time)}</button>{/if}
  </div>
{/if}

<style>
  div { display: flex; flex-wrap: wrap; gap: 6px; }
</style>

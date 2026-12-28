<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { apartInWords, forward, hearsOver, offered } from './back.ts'

  /** Sets the session back, for everyone in it, to a time at which it kept itself; and says so where it was set back (76). */
  const { goesBackTo, time, date, went, does }: {
    readonly goesBackTo: readonly number[] | undefined; readonly time: number; readonly date: string | undefined
    /** The time it was set to last, back or forward, and the time it was: as this page was told it. */
    readonly went: { readonly to: number; readonly was: number } | undefined
    /** Left out: none of this agent's roles may. */
    readonly does: ((to: number) => Promise<void>) | undefined
  } = $props()
  let waits = $state(false)
  const back = $derived(offered(goesBackTo, time)), later = $derived(forward(goesBackTo, time)), SAYS_SO = 60
  /** Whether the way forward was there and is gone: the session kept itself since, and let go of the later times. */
  let isOver = $state(false)
  const over = hearsOver()
  $effect(() => { isOver = over(later, time) })
  const goes = async (to: number): Promise<void> => { waits = true; try { await does?.(to) } finally { waits = false } }
</script>

{#if went !== undefined && time < went.to + SAYS_SO}<p role="status">Went {went.to > went.was ? 'forward again' : 'back'} to {timeInWords(went.to, date, time)}. It was {timeInWords(went.was, date, time)}.</p>{/if}
{#if does !== undefined && isOver}<p class="quiet" role="status">It can no longer go forward again: the session has kept itself since it went back.</p>{/if}
{#if does !== undefined && (back.length > 0 || later !== undefined)}
  <div role="group" aria-label="Go back, for everyone in the session">
    {#each back as to (to)}<button type="button" disabled={waits} onclick={() => goes(to)}>Go back to {timeInWords(to, date, time)}, {apartInWords(to, time)} earlier</button>{/each}
    {#if later !== undefined}<button type="button" disabled={waits} onclick={() => goes(later)}>Go forward again to {timeInWords(later, date, time)}, {apartInWords(later, time)} later</button><span class="quiet">until the session next keeps itself</span>{/if}
  </div>
{/if}

<style>
  div { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
</style>

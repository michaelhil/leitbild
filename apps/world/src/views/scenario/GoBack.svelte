<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { type Goes, apartInWords } from './back.ts'

  /** Sets the session back, for everyone in it, to a time at which it kept itself; and says so where it was set back (76). */
  const { goes, time, date, undoes, does }: {
    readonly goes: Goes; readonly time: number; readonly date: string | undefined
    /** What going back to a time undoes, in words. */
    readonly undoes: (to: number) => string
    /** Left out: none of this agent's roles may. */
    readonly does: ((to: number) => Promise<void>) | undefined
  } = $props()
  let waits = $state(false)
  const { back, later, went, isOver } = $derived(goes)
  const go = async (to: number): Promise<void> => { waits = true; try { await does?.(to) } finally { waits = false } }
</script>

{#if went !== undefined}<p role="status">Went {went.to > went.was ? 'forward again' : 'back'} to {timeInWords(went.to, date, time)}. It was {timeInWords(went.was, date, time)}.</p>{/if}
{#if does !== undefined && isOver}<p class="quiet" role="status">It can no longer go forward again: the session has kept itself since it went back.</p>{/if}
{#if does !== undefined && (back.length > 0 || later !== undefined)}
  <div role="group" aria-label="Go back, for everyone in the session">
    {#each back as to (to)}<p><button type="button" disabled={waits} onclick={() => go(to)}>Go back to {timeInWords(to, date, time)}, {apartInWords(to, time)} earlier</button> <span class="quiet">{undoes(to)}</span></p>{/each}
    {#if later !== undefined}<p><button type="button" disabled={waits} onclick={() => go(later)}>{#if later > time}Go forward again to {timeInWords(later, date, time)}, {apartInWords(later, time)} later{:else}Go to {timeInWords(later, date, time)} again, as it was before it went back{/if}</button> <span class="quiet">until the session next keeps itself</span></p>{/if}
  </div>
{/if}

<style>
  div { display: grid; gap: 6px; } div p { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; overflow-wrap: anywhere; } span { font-size: 12px; }
</style>

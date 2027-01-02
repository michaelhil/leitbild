<script lang="ts">
  import { tick } from 'svelte'
  import { agoInWords, bytesInWords } from './in-words.ts'
  import { type InBin, detailsInBin, isForThem, isGroup } from './yours.ts'

  /** What lies in the bin: each is brought back, and a session can be ended for good. What was kept goes by itself, so nothing is offered for that. */
  const { all, me, ends = true, now, busy, asksFor }: {
    readonly all: readonly InBin[]
    /** The name of this person, where it is known. */
    readonly me: string | undefined
    /** Whether this person may end one for good. */
    readonly ends?: boolean
    readonly now: number; readonly busy: boolean; readonly asksFor: (one: InBin, action: 'bring back' | 'end') => Promise<unknown>
  } = $props()
  let ending = $state<string>(), leave = $state<HTMLButtonElement>()
  const asksToEnd = async (under: string): Promise<void> => { ending = under; await tick(); leave?.focus() }
  const leaves = async (under: string): Promise<void> => { ending = undefined; await tick(); document.getElementById(`end ${under}`)?.focus() }
</script>

<section aria-labelledby="bin">
  <h2 id="bin">In the bin</h2>
  <p class="quiet">Nobody comes into a session that lies here. Brought back, it is as it was.</p>
  <ul>
    {#each all as one (one.under)}
      <li>
        <div class="what"><b>{one.called}</b> <span class="is">{isGroup(one) ? 'group' : one.scenario === undefined ? 'kept' : 'session'}</span><p class="quiet">{detailsInBin(one, me).join(' · ')}</p></div>
        <span class="size">{isGroup(one) ? '' : bytesInWords(one.bytes)}</span> <time datetime={one.since}>came there {agoInWords(one.since, now)}</time>
        {#if ending === one.under}
          <div role="group" aria-label="End {one.called} for good"><p>Everything of it is gone then, for everybody who was in it, and nobody can bring it back.</p>
            <button type="button" disabled={busy} onclick={() => { ending = undefined; void asksFor(one, 'end') }}>End for good</button> <button type="button" bind:this={leave} onclick={() => leaves(one.under)}>No</button></div>
        {:else}<div>
          {#if isForThem(one)}<button type="button" disabled={busy} aria-label="Bring back {one.called}" onclick={() => asksFor(one, 'bring back')}>Bring back</button>{/if}
          {#if ends && one.scenario !== undefined}<button type="button" id="end {one.under}" disabled={busy} aria-label="End {one.called} for good" onclick={() => asksToEnd(one.under)}>End for good …</button>{/if}</div>{/if}
      </li>
    {:else}<li>Nothing lies in the bin.</li>{/each}
  </ul>
</section>

<style>
  section, ul { display: grid; gap: 10px; } li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 10px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  .what { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; } li p, time { font-size: 13px; } .size { min-width: 5em; text-align: right; } time { min-width: 10em; } [role=group] { flex: 1 1 100%; } [role=group] p { margin-bottom: 8px; }
  .is { padding: 1px 8px; border-radius: 99px; background: var(--lb-canvas); font-size: 12px; }
</style>

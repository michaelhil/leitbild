<script lang="ts">
  import { Play, Undo2, X } from 'lucide-svelte'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { lfrEventGroups, lfrEvents, type LfrEvent } from '../model.ts'

  // What an instructor can let happen to the unit, in groups, each fault with what takes it back beside it. None of it is an operator's control.
  const { label, running, happen, close }: { readonly label: string; /** The event that is on its way, if any. */ readonly running: string | null; readonly happen: (event: LfrEvent) => void; readonly close: () => void } = $props()

  const events: ReadonlyArray<LfrEvent> = lfrEvents
  const groups = Object.entries(lfrEventGroups).map(([id, title]) => ({ id, title, rows: events.filter(({ group }) => group === id).map(event => ({ event, back: events.find(({ id }) => id === event.back) })) }))
  let dialog = $state<HTMLElement | null>(null)

  const keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  runOnMount(() => { dialog?.focus() })
</script>

<div class="process-transient-backdrop" role="presentation" onmousedown={close}>
  <div bind:this={dialog} class="process-transient-modal" role="dialog" aria-modal="true" aria-label="Instructor: faults on {label}" tabindex="-1" onmousedown={event => event.stopPropagation()} onkeydown={keydown}>
    <header class="process-transient-header">
      <div>
        <strong>Instructor: faults · {label}</strong>
        <span>Let something go wrong, for training. The crew sees only what the plant then does.</span>
      </div>
      <button type="button" aria-label="Close the instructor's faults" title="Close" onclick={close}><X size={18} aria-hidden="true" /></button>
    </header>
    <div class="process-transient-list">
      {#each groups as { id, title, rows } (id)}
        <section aria-label={title}>
          <h3>{title}</h3>
          {#each rows as { event, back } (event.id)}
            <article class="process-transient-row">
              <div class="process-transient-copy"><strong>{event.label}</strong><span>{event.what}</span></div>
              <button type="button" class="process-transient-play" aria-label="Let it happen on {label}: {event.label}" title="Let it happen: {event.label}" disabled={running !== null} onclick={() => happen(event)}><Play size={18} fill="currentColor" aria-hidden="true" /></button>
              {#if back !== undefined}<button type="button" class="back" title={back.what} disabled={running !== null} onclick={() => happen(back)}><Undo2 size={16} aria-hidden="true" /><span>{back.label}</span></button>{:else}<span></span>{/if}
            </article>
          {/each}
        </section>
      {/each}
    </div>
  </div>
</div>

<style>
  section { display: grid; gap: 6px; }
  h3 { margin: 6px 0 0; color: var(--text); font-size: 13px; }
  .process-transient-row { grid-template-columns: minmax(0, 1fr) auto 190px; }
  .back {
    display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); color: var(--text);
    font: inherit; font-size: 12px; line-height: 1.25; text-align: left; cursor: pointer;
  }
  .back:hover:not(:disabled) { background: color-mix(in srgb, var(--border) 38%, var(--panel)); }
  .back:disabled { opacity: 0.48; cursor: default; }
  @media (max-width: 640px) { .process-transient-row { grid-template-columns: minmax(0, 1fr) auto; } .back { grid-column: 1 / -1; } }
</style>

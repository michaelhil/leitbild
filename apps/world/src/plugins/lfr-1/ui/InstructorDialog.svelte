<script lang="ts">
  import { untrack } from 'svelte'
  import { Play, Undo2, X } from 'lucide-svelte'
  import type { SceneId } from '../../../core/model/index.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { lfrEventGroups, lfrEvents, type LfrEvent } from '../../../engines/lead-plant/laws/model.ts'
  import { whatHappened, type Happened } from './send.ts'

  // What an instructor can let happen to the unit, in groups, each fault with what takes it back beside it. None of it is an operator's control.
  // Above them what was let happen so far: the crew's own log leaves it out. It closes with each press, so it reads that once.
  const { sceneId, plantId, label, running, happen, close }: { readonly sceneId: SceneId; readonly plantId: string; readonly label: string; /** The event that is on its way, if any. */ readonly running: string | null; readonly happen: (event: LfrEvent) => void; readonly close: () => void } = $props()

  const events: ReadonlyArray<LfrEvent> = lfrEvents
  const groups = Object.entries(lfrEventGroups).map(([id, title]) => ({ id, title, rows: events.filter(({ group }) => group === id).map(event => ({ event, back: events.find(({ id }) => id === event.back) })) }))
  let dialog = $state<HTMLElement | null>(null)
  const scene = untrack(() => sceneId), plant = untrack(() => plantId)
  let happened = $state.raw<ReadonlyArray<Happened> | null>(null)
  let failure = $state<string | null>(null)

  const keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  runOnMount(() => {
    dialog?.focus()
    let closed = false
    whatHappened(scene, plant).then(events => { if (!closed) happened = events }, error => { if (!closed) failure = error instanceof Error ? error.message : String(error) })
    return () => { closed = true }
  })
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
      <section aria-label="What was let happen so far">
        <h3>What was let happen so far</h3>
        {#if failure !== null}<p role="alert">It cannot be read: {failure}</p>
        {:else if happened === null}<p>Reading it.</p>
        {:else if happened.length === 0}<p>Nothing.</p>
        {:else}<ol>{#each happened as { id, at, label: what } (id)}<li><time datetime={at}>{at.slice(11, 19)}</time> {what}</li>{/each}</ol>{/if}
        <p class="besides">Only this window shows it, the latest first. The crew's operations log leaves it out. What the scene does by itself does not stand here.</p>
      </section>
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
  p, ol { margin: 0; color: var(--text); font-size: 13px; line-height: 1.4; }
  ol { max-height: 116px; overflow: auto; padding: 0; list-style: none; }
  time { color: var(--muted); font-variant-numeric: tabular-nums; }
  .besides { color: var(--muted); font-size: 12px; }
  .process-transient-row { grid-template-columns: minmax(0, 1fr) auto 190px; }
  .back {
    display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); color: var(--text);
    font: inherit; font-size: 12px; line-height: 1.25; text-align: left; cursor: pointer;
  }
  .back:hover:not(:disabled) { background: color-mix(in srgb, var(--border) 38%, var(--panel)); }
  .back:disabled { opacity: 0.48; cursor: default; }
  @media (max-width: 640px) { .process-transient-row { grid-template-columns: minmax(0, 1fr) auto; } .back { grid-column: 1 / -1; } }
</style>

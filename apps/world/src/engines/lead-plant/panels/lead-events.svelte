<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { LfrEvent } from '../laws/model.ts'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { EVENT_GROUPS, happenedIn } from './lead-events.ts'
  import { becameOf, standsWords, unitOf, type Became } from './lead-read.ts'

  /**
   * The instructor's window: what can be let happen to a lead-cooled unit, in groups, each fault with what takes it back beside it.
   * `held` is the component "lead-plant/events" beside the unit; each event is an action of it. A press requests the action, and the
   * line under the heading says what the unit answered: what it told, or that it was not done, and then the page says why under the
   * panel. Above the groups stands what was let happen so far, as far as the page was told of it. While the unit's engine stands the
   * window says so at its top, and nothing can be let happen.
   */
  const { held, all, lines, time: now, date, broken, may, request }: PanelGiven = $props()
  const stands = $derived(standsWords(unitOf(held, all), date, now)), happened = $derived(happenedIn(lines, held.name))
  /** The event that is on its way, and what became of the last. */
  let running = $state<string>(), became = $state.raw<Became>()
  /** What nothing brings back was pressed once: it says what is lost, and takes a second press. */
  let sure = $state<string>()
  const able = (event: LfrEvent): boolean => stands === undefined && running === undefined && broken === undefined && may(held.name, event.id)
  const happen = async (event: LfrEvent): Promise<void> => {
    if (running !== undefined) return
    if (event.loses !== undefined && sure !== event.id) { sure = event.id; return }
    sure = undefined
    running = event.id
    try { became = becameOf(event.label, await request(held.name, event.id)) } finally { running = undefined }
  }
</script>

<div class="events">
  {#if stands !== undefined}<p class="wrong" role="alert">{stands}</p>{/if}
  <h2>Instructor: faults</h2>
  <p class="quiet">Let something go wrong, for training. A crew whose role does not see this component sees only what the plant then does.</p>
  <p class="became" class:wrong={became?.refused === true} role="status">{became?.text ?? ''}</p>
  <section aria-label="What was let happen so far">
    <h3>What was let happen so far</h3>
    {#if happened.length === 0}<p>Nothing.</p>
    {:else}<ol>{#each happened as { n, time, label } (n)}<li><span class="quiet">{timeInWords(time, date, now)}</span> {label}</li>{/each}</ol>{/if}
    <p class="quiet besides">The latest first. What the scenario does by itself does not stand here.</p>
  </section>
  {#each EVENT_GROUPS as { id, title, rows } (id)}
    <details>
      <summary>{title} <span class="quiet">{rows.length}</span></summary>
      {#each rows as { event, back } (event.id)}
        <article>
          <div class="copy"><strong>{event.label}</strong><span>{event.what}</span></div>
          <button type="button" aria-label="{sure === event.id ? 'Press again' : 'Let it happen'}: {event.label}" disabled={!able(event)} onclick={() => { void happen(event) }} onblur={() => { if (sure === event.id) sure = undefined }}>{sure === event.id ? 'Press again' : 'Let it happen'}</button>
          {#if sure === event.id}<p class="loses" role="status">{event.loses}</p>{/if}
          {#if back !== undefined}<button type="button" class="back" title={back.what} disabled={!able(back)} onclick={() => { void happen(back) }}>{back.label}</button>{/if}
        </article>
      {/each}
    </details>
  {/each}
</div>

<style>
  .events { display: grid; gap: 8px; min-width: 0; font-size: 13px; }
  h2 { font-size: 16px; } h3 { margin: 0; font-size: 13px; } p { margin: 0; overflow-wrap: anywhere; }
  /* Two lines, always: what became of a press moves no button. */
  .became { box-sizing: border-box; height: 36px; overflow: auto; }
  section { display: grid; gap: 4px; }
  ol { max-height: 116px; margin: 0; padding: 0; overflow: auto; list-style: none; } ol span { font-variant-numeric: tabular-nums; }
  .besides { font-size: 12px; }
  details { border-top: 1px solid var(--edge); }
  summary { min-height: 32px; line-height: 32px; font-weight: 600; }
  article { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 6px; padding: 6px 0; border-top: 1px solid var(--edge); }
  .copy { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; } .copy span { color: var(--quiet); }
  /* Under the button that was pressed, so that it stays where it is. */
  .loses { grid-column: 1 / -1; font-weight: 600; }
  .back { grid-column: 1 / -1; justify-self: start; min-height: 32px; font-size: 12px; white-space: normal; text-align: left; }
</style>

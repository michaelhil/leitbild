<script lang="ts">
  import { onDestroy, untrack } from 'svelte'
  import { saidBy } from '@leitbild/view'
  import type { PanelGiven } from '../../../views/panel.ts'
  import Chart from '../Chart.svelte'
  import Options from '../Options.svelte'
  import Tries from '../Tries.svelte'
  import { becomesOf, beginsBy, chartOf, goalsIn, labelOf, optionsOf, partsOf, pickedIn, toTryIn } from '../seen.ts'
  import { untilItsTurn } from '../turn.ts'

  /** A schedule: what stands in its way, its options beside each other, the one that is shown as a picture over time, and what can be tried. */
  const given: PanelGiven = $props()
  /** An answer in sentences, and where it stands: at what it was asked of. */
  type Told = { readonly about: string; readonly list: readonly string[]; readonly at: Place }
  type Place = 'options' | 'task' | 'tries'
  let by = $state<'crew' | 'item'>('crew'), picked = $state<string>(), busy = $state(false), told = $state.raw<Told>()
  const is = $derived(given.held.variables ?? {}), problems = $derived((is.problems ?? []) as readonly string[])
  const now = $derived(given.date === undefined ? undefined : Date.parse(given.date) + given.time * 1000)
  const chart = $derived(chartOf(given, given.held, by, now)), options = $derived(optionsOf(given, given.held)), task = $derived(pickedIn(given, given.held, picked)), shown = $derived(options.find(one => one.shown)), tasks = $derived(toTryIn(given, given.held))
  const list = $derived((told?.list ?? []).map(one => partsOf(given, given.held, one))), named = $derived(new Set(list.flatMap(parts => parts.flatMap(part => part.task ?? []))))
  const pick = (name: string): void => { picked = name; given.choose(name) }
  /** Whether it waits for another plan to be worked out; and which request is wanted: the last one, until nobody waits for it any more. */
  let waits = $state(false), last = 0, refused = $state.raw<{ readonly at: Place; readonly says: string }>()
  const stopWaiting = (): void => { last += 1; busy = waits = false }
  onDestroy(() => { last += 1 })
  /** Requests something, again while another plan is worked out, and keeps the sentences that are told. That it waits is no refusal: only what is refused in the end is said. */
  const askAt = (at: Place) => async (component: string, action: string, sent: Parameters<PanelGiven['request']>[2], about: string): Promise<void> => {
    const mine = last += 1, isWanted = (): boolean => mine === last
    busy = true, refused = undefined
    try {
      const answer = await untilItsTurn(() => given.ask(component, action, sent), isWaiting => { if (isWanted()) waits = isWaiting; return isWanted() })
      if (!isWanted()) return
      if (!answer.done) refused = { at, says: saidBy(answer) }
      const list = !answer.done ? undefined : action === 'try' ? becomesOf(given, given.held, answer.tells) : (answer.tells as { readonly list?: readonly string[] } | undefined)?.list
      told = list === undefined ? undefined : { about, list, at }
    } finally { if (isWanted()) busy = waits = false }
  }
  /** Once for as long as this panel stands: refused, it says so, and whoever looks presses the button. */
  let hasBegun = false
  $effect(() => {
    if (hasBegun || !beginsBy(given.held, given.follows.begins, given.may)) return
    hasBegun = true
    untrack(() => { void askAt('options')(given.held.name, 'work out', undefined, '') })
  })
</script>

{#snippet answered(at: Place)}
  {#if refused?.at === at}<p class="wrong" role="alert">{refused.says}</p>{/if}
  {#if told?.at === at}
    <section class="told" aria-label={told.about} role="status">
      <div class="line"><h3>{told.about}</h3><button type="button" onclick={() => { told = undefined }}>Close</button></div>
      <ul>{#each list as parts, i (i)}<li>{#each parts as { says, task }, k (k)}{#if task === undefined}{says}{:else}<button type="button" class="named" onclick={() => pick(task)}>{says}</button>{/if}{/each}</li>{/each}</ul>
    </section>
  {/if}
{/snippet}

{#snippet workOut()}{#if given.may(given.held.name, 'work out')}<button type="button" disabled={busy} onclick={() => askAt('options')(given.held.name, 'work out', undefined, '')}>{waits ? 'Waiting for its turn …' : busy ? 'Working …' : 'Work out'}</button>{/if}{/snippet}

<div class="schedule">
  <div class="line">
    {#if options.length > 0}{@render workOut()}{/if}
    {#if waits}<button type="button" onclick={stopWaiting}>Stop waiting</button>{/if}
    <button type="button" onclick={() => given.choose(given.held.name)}>Try something else …</button>
    {#if typeof is['worked out at'] === 'string'}<span class="quiet">Worked out at {is['worked out at'].slice(11, 16)}, session time</span>{/if}
  </div>
  {#if problems.length > 0}
    <section aria-label="Problems"><h3>{is.ready === true ? 'To know before it is trusted' : 'It cannot be worked out as it is'}</h3><ul class:wrong={is.ready !== true}>{#each problems as one, i (i)}<li>{one}</li>{/each}</ul></section>
  {/if}
  {#if options.length > 0}<Options {options} goals={goalsIn(given, given.held)} {given} {busy} ask={askAt('options')} title={labelOf(given, given.held.name)} />{/if}
  {@render answered('options')}
  {#if chart === undefined}<p class="line quiet">{busy && options.length === 0 ? 'The options are being worked out: that takes some seconds.' : options.length === 0 ? 'No option yet.' : 'No option is shown.'} {#if options.length === 0}{@render workOut()}{/if}</p>
  {:else}
    <section aria-label="Tasks over time">
      <div class="line">
        <h3>{shown?.label ?? 'Tasks over time'}</h3>
        <button type="button" aria-pressed={by === 'crew'} onclick={() => { by = 'crew' }}>By crew</button><button type="button" aria-pressed={by === 'item'} onclick={() => { by = 'item' }}>By item</button>
      </div>
      {#if shown?.old}<p class="wrong">The schedule was changed since this was worked out.</p>{/if}
      {#each chart.late as one, at (at)}<p class="wrong">{one}</p>{/each}
      <Chart {chart} {picked} {pick} {named} {given} />
      {#if task !== undefined}
        <div class="task">
          <b>{task.label}</b>
          <p>{task.hours}. With: {task.by}. {task.spare} to spare.{#if task.late !== undefined}<span class="wrong"> {task.late} late.</span>{/if}</p>
          {#if task.after.length > 0}<p class="line"><span class="quiet">It waits for</span>{#each task.after as one (one.name)}<button type="button" onclick={() => pick(one.name)}>{one.label}</button>{/each}</p>{/if}
          {#if shown !== undefined && given.may(shown.name, 'explain')}<button type="button" disabled={busy} onclick={() => askAt('task')(shown.name, 'explain', { ask: 'why it starts then', task: task.name }, `Why ${task.label} starts then`)}>Why does it start then?</button>{/if}
        </div>
      {/if}
      {@render answered('task')}
    </section>
    {#if shown !== undefined}<Tries schedule={given.held.name} {tasks} {picked} {pick} {options} {shown} zone={String(given.held.parameters?.['time zone'])} {given} {busy} ask={askAt('tries')} />{@render answered('tries')}{/if}
  {/if}
</div>

<style>
  .schedule, section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; } .schedule { gap: 14px; font-size: 13px; } h3 { font-size: 14px; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } button { min-height: 32px; } [aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .told { padding: 8px 10px; border: 1px solid var(--accent); border-radius: 6px; } .named { display: inline; min-height: 0; padding: 0; border: 0; background: none; color: var(--accent); font: inherit; text-align: left; text-decoration: underline; white-space: normal; }
  ul { display: grid; gap: 2px; padding-left: 18px; } li, p { overflow-wrap: anywhere; } .task { display: grid; gap: 6px; justify-items: start; padding: 8px 10px; border: 1px solid var(--edge); border-radius: 6px; } .task button { white-space: normal; text-align: left; }
</style>

<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import { hourIn } from './hours.ts'
  import type { OptionSeen, ToTry } from './seen.ts'

  /** What one can try with a task: that it is finished by another hour, and that it lasts longer or shorter. No rule and no task is changed. */
  const { schedule, tasks, picked, pick, options, shown, zone, given, busy, ask }: {
    readonly schedule: string; readonly tasks: readonly ToTry[]; readonly picked: string | undefined; readonly pick: (task: string) => void
    /** `shown`: the option on which it is tried how long a task lasts. */
    readonly options: readonly OptionSeen[]; readonly shown: OptionSeen; readonly zone: string; readonly given: Pick<PanelGiven, 'may'>; readonly busy: boolean
    readonly ask: (component: string, action: string, sent: Parameters<PanelGiven['request']>[2], about: string) => Promise<void>
  } = $props()
  /** The hour that was asked for last, and the option that came of it. */
  let asked = $state.raw<{ readonly task: string; readonly by: string }>()
  const came = $derived(options.find(one => asked !== undefined && one.requested?.task === asked.task && one.requested.by === asked.by))
  const task = $derived(tasks.find(one => one.name === picked) ?? tasks.find(one => one.aims) ?? tasks.at(-1))
  const sent = (event: SubmitEvent, name: string): string => { event.preventDefault(); return String(new FormData(event.currentTarget as HTMLFormElement).get(name)) }
  const byThen = (event: SubmitEvent, { name, label }: ToTry): Promise<void> => {
    const clock = sent(event, 'by')
    asked = { task: name, by: hourIn(zone, clock) }
    return ask(schedule, 'work out', { label: `${label}, by ${clock.slice(11, 16)} on ${clock.slice(0, 10)}`, ...asked }, '')
  }
  const asLong = (event: SubmitEvent, { name, label }: ToTry): Promise<void> => {
    const lasts = Number(sent(event, 'lasts'))
    return ask(shown.name, 'try', { task: name, lasts }, `If “${label}” takes ${lasts} h in “${shown.label}”`)
  }
</script>

{#if task !== undefined && (given.may(schedule, 'work out') || given.may(shown.name, 'try'))}
  <section aria-label="Try something">
    <h3>What if …</h3>
    <label>Task<select value={task.name} onchange={event => pick(event.currentTarget.value)}>{#each tasks as one (one.name)}<option value={one.name}>{one.label}</option>{/each}</select></label>
    {#key task.name}
      {#if given.may(schedule, 'work out')}
        <form onsubmit={event => byThen(event, task)}><label>must be finished by<input type="datetime-local" name="by" value={task.by} required /></label><button disabled={busy}>Can it be done?</button><span class="quiet">The answer comes as one more option.</span></form>
        {#if came !== undefined}<p role="status"><b>{came.label}: {came.is}.</b> {came.is === 'fits' ? `Finished ${came.finishes}, costs ${came.cost} beside, buys ${came.buys}.` : came.says} It stands beside the others now.</p>{/if}
      {/if}
      {#if given.may(shown.name, 'try')}
        <form onsubmit={event => asLong(event, task)}><label>takes so many hours<input type="number" name="lasts" value={task.lasts} min="0" step="any" required /></label><button disabled={busy}>What becomes of it?</button><span class="quiet">The same order and the same crews; nothing is changed.</span></form>
      {/if}
    {/key}
  </section>
{/if}

<style>
  section { display: grid; justify-items: start; gap: 8px; min-width: 0; } h3 { font-size: 14px; } form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); max-width: 100%; } select, input { max-width: 100%; min-height: 32px; } input[type='number'] { width: 7em; } button { min-height: 32px; } span { font-size: 12px; align-self: center; }
</style>

<script lang="ts">
  import { type ActionSpec, type Data, type Named, timeInWords } from '@leitbild/scenario'
  import { goesOnBy, goesOnTo, howLong, isNextDay, timeAt } from './going-on.ts'

  /** Lets the session go on to a time and stand there; and says so while it does. The speed "stands" ends it. */
  const { spec, goal, speed, limit, time, date, sends }: {
    /** The action as its definition says it. Undefined: none of this agent's roles may request it. */
    readonly spec: ActionSpec | undefined
    /** The time it goes on to now, if it does. */
    readonly goal: number | undefined
    /** At which it runs now, as far as it is told. */
    readonly speed: number | undefined
    readonly limit: number | undefined; readonly time: number; readonly date: string | undefined; readonly sends: (sent: Named<Data>) => Promise<unknown>
  } = $props()
  const STEPS = [['+ 10 min', 600], ['+ 1 h', 3600]] as const
  let clock = $state(''), waits = $state(false)
  const at = $derived(timeAt(clock, time, date)), isTomorrow = $derived(at !== undefined && isNextDay(at, time, date))
  const send = async (sent: Named<Data>): Promise<void> => { waits = true; try { await sends(sent); clock = '' } finally { waits = false } }
</script>

{#if goal !== undefined && speed !== 0}<p role="status">Going on to {timeInWords(goal, date, time)}{speed === undefined ? '' : ` at × ${speed}`}. Then it stands.</p>{/if}
{#if spec !== undefined}
  <details><summary>Go on to …</summary>
    <div>
      {#if spec.with?.by !== undefined}{#each STEPS as [says, seconds] (seconds)}<button type="button" disabled={waits} onclick={() => send(goesOnBy(spec, seconds, limit))}>{says}</button>{/each}{/if}
      {#if spec.with?.time !== undefined}
        <form onsubmit={event => { event.preventDefault(); if (at !== undefined) void send(goesOnTo(spec, at, limit)) }}>
          <label>Time <input type="time" step="1" required bind:value={clock} /></label> <button disabled={waits || at === undefined}>Go on{isTomorrow ? ' to tomorrow' : ''}</button>
        </form>
        {#if at !== undefined && isTomorrow}<p class="quiet">It is {timeInWords(time, date)} now. That hour comes tomorrow, in {howLong(at - time)}.</p>{/if}
      {/if}
    </div>
  </details>
{/if}

<style>
  div, form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } div { margin-top: 6px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } summary { cursor: pointer; }
</style>

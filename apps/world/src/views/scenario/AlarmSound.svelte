<script lang="ts">
  import { untrack } from 'svelte'
  import type { Held } from '@leitbild/view'
  import { HELD, askingIn, hasAlarms, heardOf, soundKept } from './alarm-sound.ts'
  import { type Audible, soundedSince, switchSays } from './heard.ts'
  import { type Loudspeaker, loudspeaker } from './loudspeaker.ts'
  import type { Definitions } from './shown.ts'

  /** The sound of the alarms, where this agent has a list of them, and of what sounds near it, as a horn: a switch that this browser remembers, and `Silence` for the
   *  alarm that sounds now. */
  const { all, definitions, near = [], sounds }: {
    readonly all: ReadonlyMap<string, Held>; readonly definitions: Definitions
    /** What this agent would hear now, by its roles. */
    readonly near?: readonly Audible[]
    /** Told what stops the sound while there is one, and whether the browser holds it back, so that both are there where this is not seen. */
    readonly sounds: (silence: (() => void) | undefined, isHeld: boolean) => void
  } = $props()
  const kept = soundKept(() => localStorage)
  let isOn = $state(kept.isOn()), silenced = $state.raw<ReadonlySet<string>>(new Set()), isHeld = $state(false), speaker: Loudspeaker | undefined
  const says = $derived(switchSays(hasAlarms(all, definitions), near)), asking = $derived(askingIn(all, definitions)), heard = $derived(isOn ? heardOf(asking, silenced) : undefined)
  const silence = (): void => { silenced = new Set(asking.map(({ time }) => time)) }
  const turn = (is: boolean): void => { isOn = is; kept.keep(is) }
  $effect(() => { const its = loudspeaker(is => { isHeld = is }); speaker = its; return () => { speaker = undefined; its.end() } })
  $effect(() => { const tone = heard; speaker?.plays(tone) })
  /** How often each had sounded when it was last told. What this agent comes near to is not heard for what was before. */
  let had: ReadonlyMap<string, number> = new Map()
  $effect(() => { const now = near; untrack(() => { if (isOn) for (const sound of soundedSince(had, now)) speaker?.once(sound); had = new Map(now.map(({ name, times }) => [name, times])) }) })
  $effect(() => { const stops = heard === undefined ? undefined : silence, is = heard !== undefined && isHeld; untrack(() => sounds(stops, is)) })
</script>

<svelte:window onpointerdown={() => speaker?.pressed()} onkeydown={() => speaker?.pressed()} />
{#if says !== undefined}
  <div role="group" aria-label={says}>
    <label><input type="checkbox" checked={isOn} onchange={event => turn(event.currentTarget.checked)} /> {says}</label>
    {#if heard !== undefined}<button type="button" title="The sound stops. The alarms still ask, and a new one sounds again." onclick={silence}>Silence</button>{/if}
    {#if (heard !== undefined || near.length > 0) && isHeld}<span role="status">{HELD}</span>{/if}
  </div>
{/if}

<style>div { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; } span { flex: 1 1 100%; }</style>

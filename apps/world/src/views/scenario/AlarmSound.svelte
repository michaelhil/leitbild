<script lang="ts">
  import type { Held } from '@leitbild/view'
  import { askingIn, hasAlarms, heardOf, soundKept } from './alarm-sound.ts'
  import { type Loudspeaker, loudspeaker } from './loudspeaker.ts'
  import type { Definitions } from './shown.ts'

  /** The sound of the alarms, where this agent has a list of them: a switch that this browser remembers, and `Silence` for what sounds now. */
  const { all, definitions }: { readonly all: ReadonlyMap<string, Held>; readonly definitions: Definitions } = $props()
  const kept = soundKept(() => localStorage)
  let isOn = $state(kept.isOn()), silenced = $state.raw<ReadonlySet<string>>(new Set()), isHeld = $state(false), speaker: Loudspeaker | undefined
  const has = $derived(hasAlarms(all, definitions)), asking = $derived(askingIn(all, definitions)), heard = $derived(isOn ? heardOf(asking, silenced) : undefined)
  const turn = (is: boolean): void => { isOn = is; kept.keep(is) }
  $effect(() => { const its = loudspeaker(is => { isHeld = is }); speaker = its; return () => { speaker = undefined; its.end() } })
  $effect(() => { const tone = heard; speaker?.plays(tone) })
</script>

<svelte:window onpointerdown={() => speaker?.pressed()} onkeydown={() => speaker?.pressed()} />
{#if has}
  <div role="group" aria-label="Alarm sound">
    <label><input type="checkbox" checked={isOn} onchange={event => turn(event.currentTarget.checked)} /> Alarm sound</label>
    {#if heard !== undefined}<button type="button" title="The sound stops. The alarms still ask, and a new one sounds again." onclick={() => { silenced = new Set(asking.map(({ time }) => time)) }}>Silence</button>{/if}
    {#if heard !== undefined && isHeld}<span role="status">Your browser holds the sound back until you press something on this page.</span>{/if}
  </div>
{/if}

<style>div { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; } span { flex: 1 1 100%; }</style>

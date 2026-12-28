<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { HeldRequest } from '../../../views/client.ts'
  import type { PanelGiven } from '../../../views/panel.ts'

  /**
   * A helm: a course and a speed. A button or a typed number is one order. The slider holds one request open for as long as a hand is
   * on it: the vessel follows, and one line is written, with the last. The visual says with `action` which action orders them, and with
   * `shows` what is ordered now, and as `fastest` the most the vessel sails, in km/h.
   */
  const { held, visual, follows, definition, request, hold }: PanelGiven = $props()
  const action = $derived(String(visual.action)), says = $derived(definition.actions?.[action]?.with ?? {})
  const parts = [{ name: 'course', step: 5, less: '5 degrees to port', more: '5 degrees to starboard' }, { name: 'speed', step: 1, less: 'one slower', more: 'one faster' }] as const
  const now = (name: string): number | undefined => (typeof follows[name] === 'number' ? Math.round(follows[name] * 10) / 10 : undefined)
  const most = (name: string): number => (name === 'speed' && typeof follows.fastest === 'number' ? Math.floor(follows.fastest / 1.852 * 2 + 1e-6) / 2 : says[name]?.limits?.[1] ?? Infinity)
  const least = (name: string): number => says[name]?.limits?.[0] ?? -Infinity
  /** The next whole step from what is ordered; a course goes round, and nothing passes the limits. */
  const stepped = (name: string, step: number, way: 1 | -1): number => {
    const from = now(name) ?? 0, to = way > 0 ? (Math.floor(from / step + 1e-6) + 1) * step : (Math.ceil(from / step - 1e-6) - 1) * step
    return name === 'course' ? (to + 360) % 360 : Math.max(least(name), Math.min(most(name), to))
  }
  const order = (name: string, to: number): void => { if (Number.isFinite(to)) void request(held.name, action, { [name]: to }) }

  /** The slider a hand is on, where the hand has it, and the request it holds open. */
  let hand = $state.raw<{ readonly name: string; readonly at: number }>(), open: HeldRequest | undefined
  const steers = (name: string, at: number): void => {
    if (open !== undefined && hand?.name === name) open.change({ [name]: at })
    else open?.close(), open = hold(held.name, action, { [name]: at })
    hand = { name, at }
  }
  const letsGo = (): void => { open?.close(); open = undefined, hand = undefined }
  onDestroy(letsGo)
</script>

{#each parts as { name, step, less, more } (name)}
  <div role="group" aria-label={name}>
    <span>{name}</span>
    <button type="button" aria-label={less} onclick={() => order(name, stepped(name, step, -1))}>−{step}</button>
    <input type="number" step="any" aria-label="{name} ordered" placeholder="not set" min={least(name)} max={most(name)} value={hand?.name === name ? hand.at : now(name)} onchange={event => order(name, event.currentTarget.valueAsNumber)} />
    <button type="button" aria-label={more} onclick={() => order(name, stepped(name, step, 1))}>+{step}</button>
    <span class="quiet">{says[name]?.unit ?? ''}</span>
    <input type="range" aria-label="{name}, held" aria-valuetext={hand?.name === name || now(name) !== undefined ? undefined : 'not set'} min={least(name)} max={most(name)} step={name === 'course' ? 1 : 0.5} value={hand?.name === name ? hand.at : now(name) ?? 0}
      oninput={event => steers(name, event.currentTarget.valueAsNumber)} onchange={letsGo} />
  </div>
{/each}

<style>
  div { display: grid; grid-template-columns: 4em auto 6em auto 2em; align-items: center; gap: 6px; }
  input { width: 100%; text-align: right; font-variant-numeric: tabular-nums; } input[type='range'] { grid-column: 2 / 5; padding: 0; }
</style>
